/**
 * InspectAI v2.0 Persistent State Store, Offline-First Live Sync Queue,
 * RBAC Permissions, Immutable Audit Trail, Batch AQL Runs & Derived Analytics
 *
 * Hydrates crash-safely via Zero-Bug Layer 1 Zod parsers (`safeParseStoredArray` /
 * `safeParseStoredObject`), recalculates asset health dynamically, tracks HITL defect
 * reviews/bbox edits, attaches 5-Why CAPA reports, and syncs offline queues to either
 * the live Node/FastAPI Vision Backend or local offline simulation cleanly.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SAMPLE_SPECIMENS } from '../data/sampleSpecimens';
import {
  DEFAULT_AI_CONFIG,
  SEED_ASSETS,
  SEED_AUDIT_LOGS,
  SEED_CHECKLISTS,
  SEED_INSPECTIONS,
  SEED_PLANTS,
  SEED_SYNC_QUEUE,
} from '../data/seedData';
import {
  AiEngineConfigSchema,
  AuditLogEntrySchema,
  BatchInspectionSummarySchema,
  IndustrialAssetSchema,
  InspectionRecordSchema,
  SyncQueueItemSchema,
  safeParseStoredArray,
  safeParseStoredObject,
  sanitizeBoundingBox,
} from '../schemas/inspectionSchemas';
import {
  deriveInspectionOutcome,
  pingLiveBackend,
  type BackendHealthResult,
} from '../services/aiInspectionEngine';
import { getStorageUsageStats } from '../services/imageCompressor';
import type {
  AiEngineConfig,
  AssetStatus,
  AuditAction,
  AuditLogEntry,
  AuditTargetType,
  BatchInspectionSummary,
  BoundingBox,
  CapaReport,
  ChecklistTemplate,
  DashboardMetrics,
  DefectCategory,
  DefectReviewState,
  DefectSeverity,
  DetectedDefect,
  IndustrialAsset,
  InspectionRecord,
  NcrStatus,
  PlantSite,
  RolePermissions,
  SpecimenSample,
  StorageUsageStats,
  SyncQueueItem,
  UserRole,
} from '../types/inspection';

// ============================================================================
// Exported Store, RBAC & Analytics Types
// ============================================================================

export type ToastVariant = 'default' | 'success' | 'warning' | 'destructive' | 'info';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

export interface SyncProgressState {
  current: number;
  total: number;
  currentCode?: string;
}

export interface SyncBatchSummary {
  syncedCount: number;
  failedCount: number;
  liveBackendUsed?: boolean;
  message?: string;
}

export interface AppendAuditLogInput {
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: string;
  targetCode: string;
  summary: string;
  actorName?: string;
  actorRole?: UserRole;
}

export interface TrendDayEntry {
  dateKey: string;
  label: string;
  pass: number;
  fail: number;
  review: number;
  total: number;
}

export interface DefectParetoEntry {
  category: DefectCategory;
  label: string;
  count: number;
  percentage: number;
  severity: DefectSeverity;
}

export interface PlantFilteredSlice {
  plantId: string;
  plantName: string;
  inspections: InspectionRecord[];
  assets: IndustrialAsset[];
}

export interface InspectionAnalytics extends DashboardMetrics {
  totalInspectedToday: number;
  avgConfidence: number;
  avgConfidencePercent: number;
  trend7Days: TrendDayEntry[];
  defectPareto: DefectParetoEntry[];
  aiHumanAgreementRate: number;
  reviewedAiDefectsCount: number;
  confirmedAiDefectsCount: number;
  rejectedAiDefectsCount: number;
  filteredByPlant: PlantFilteredSlice;
}

export interface InspectionStoreValue {
  inspections: InspectionRecord[];
  assets: IndustrialAsset[];
  checklists: ChecklistTemplate[];
  plants: PlantSite[];
  specimens: SpecimenSample[];
  syncQueue: SyncQueueItem[];
  aiConfig: AiEngineConfig;
  auditLogs: AuditLogEntry[];
  batchRuns: BatchInspectionSummary[];
  storageStats: StorageUsageStats;
  backendConnected: boolean;
  permissions: RolePermissions;
  hydrated: boolean;
  isSyncing: boolean;
  syncProgress: SyncProgressState | null;
  toast: ToastMessage | null;

  // Core Actions
  addInspection: (record: InspectionRecord) => InspectionRecord;
  updateDefectReview: (
    inspectionId: string,
    defectId: string,
    reviewState: DefectReviewState,
    note?: string
  ) => void;
  addManualDefect: (
    inspectionId: string,
    defect: Omit<DetectedDefect, 'id' | 'reviewState' | 'isManual'>
  ) => void;
  updateDefectBbox: (
    inspectionId: string,
    defectId: string,
    bbox: BoundingBox
  ) => void;
  attachCapaReport: (inspectionId: string, capa: CapaReport) => void;
  updateNcrStatus: (
    inspectionId: string,
    ncrStatus: NcrStatus,
    note?: string
  ) => void;
  addBatchRun: (batch: BatchInspectionSummary) => void;
  updateAiConfig: (partial: Partial<AiEngineConfig>) => void;
  setActiveRole: (role: UserRole) => void;
  syncOfflineQueue: () => Promise<SyncBatchSummary>;
  clearSyncedQueue: () => void;
  resetDemoData: () => Promise<void>;
  refreshStorageStats: () => Promise<StorageUsageStats>;
  checkBackendHealth: (urlOverride?: string) => Promise<BackendHealthResult>;
  appendAuditLog: (entry: AppendAuditLogInput) => AuditLogEntry;

  // Toast Actions
  showToast: (title: string, description?: string, variant?: ToastVariant) => void;
  dismissToast: () => void;

  // Entity Selectors
  getInspectionById: (id: string) => InspectionRecord | undefined;
  getAssetById: (id: string) => IndustrialAsset | undefined;
  getChecklistById: (id: string) => ChecklistTemplate | undefined;
  getPlantById: (id: string) => PlantSite | undefined;
}

// ============================================================================
// Pure RBAC Role Permissions Matrix
// ============================================================================

export function getRolePermissions(role: UserRole): RolePermissions {
  switch (role) {
    case 'qc_inspector':
      return {
        canCreateInspection: true,
        canApproveNcr: false,
        canVerifyCloseNcr: false,
        canConfigureAi: false,
        canResetData: false,
        canExportDataset: false,
      };
    case 'qa_lead':
      return {
        canCreateInspection: true,
        canApproveNcr: true,
        canVerifyCloseNcr: true,
        canConfigureAi: true,
        canResetData: false,
        canExportDataset: true,
      };
    case 'plant_manager':
      return {
        canCreateInspection: true,
        canApproveNcr: true,
        canVerifyCloseNcr: true,
        canConfigureAi: true,
        canResetData: true,
        canExportDataset: true,
      };
  }
}

// ============================================================================
// Persistence Keys & Helpers
// ============================================================================

const STORAGE_KEYS = {
  inspections: '@inspectai:v1:inspections',
  assets: '@inspectai:v1:assets',
  checklists: '@inspectai:v1:checklists',
  syncQueue: '@inspectai:v1:syncQueue',
  aiConfig: '@inspectai:v1:aiConfig',
  auditLogs: '@inspectai:v2:auditLogs',
  batchRuns: '@inspectai:v2:batchRuns',
} as const;

const MAX_AUDIT_LOG_ENTRIES = 250;
const MAX_BATCH_RUNS = 50;

const INITIAL_STORAGE_STATS: StorageUsageStats = {
  usedBytes: 0,
  budgetBytes: 5 * 1024 * 1024,
  percentUsed: 0,
  itemCount: 0,
};

const CATEGORY_LABELS: Record<DefectCategory, string> = {
  surface_crack: 'Surface Crack',
  weld_porosity: 'Weld Porosity',
  solder_bridge: 'Solder Bridge',
  corrosion: 'Corrosion & Pitting',
  misalignment: 'Misalignment',
  coating_void: 'Coating Void',
  dimensional_burr: 'Dimensional Burr',
};

const SEVERITY_RANK: Record<DefectSeverity, number> = {
  minor: 1,
  major: 2,
  critical: 3,
};

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeParseChecklists(
  raw: string | null | undefined,
  fallback: ChecklistTemplate[]
): ChecklistTemplate[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed.every(
        (item) =>
          item &&
          typeof item === 'object' &&
          typeof (item as ChecklistTemplate).id === 'string' &&
          Array.isArray((item as ChecklistTemplate).items)
      )
    ) {
      return parsed as ChecklistTemplate[];
    }
  } catch {
    // Fall through to clean default
  }
  return fallback;
}

function isNcrClosed(status: NcrStatus | undefined): boolean {
  return status === 'resolved' || status === 'verified';
}

function countActiveDefects(defects: DetectedDefect[]): number {
  return defects.filter((d) => d.reviewState !== 'rejected').length;
}

function deriveAssetStatus(
  healthScore: number,
  openDefects: number,
  hasOpenCritical: boolean
): AssetStatus {
  if (healthScore < 65 || hasOpenCritical) {
    return 'critical';
  }
  if (healthScore < 84 || openDefects > 0) {
    return 'warning';
  }
  return 'healthy';
}

function toLocalDateKey(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toWeekdayShort(date: Date): string {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return names[date.getDay()] ?? 'Day';
}

// ============================================================================
// React Context & Provider Implementation
// ============================================================================

const InspectionContext = createContext<InspectionStoreValue | undefined>(undefined);

export interface InspectionProviderProps {
  children: React.ReactNode;
}

export function InspectionProvider({ children }: InspectionProviderProps): React.ReactElement {
  const [inspections, setInspections] = useState<InspectionRecord[]>(() =>
    cloneValue(SEED_INSPECTIONS)
  );
  const [assets, setAssets] = useState<IndustrialAsset[]>(() => cloneValue(SEED_ASSETS));
  const [checklists, setChecklists] = useState<ChecklistTemplate[]>(() =>
    cloneValue(SEED_CHECKLISTS)
  );
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>(() =>
    cloneValue(SEED_SYNC_QUEUE)
  );
  const [aiConfig, setAiConfig] = useState<AiEngineConfig>(() =>
    cloneValue(DEFAULT_AI_CONFIG)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    cloneValue(SEED_AUDIT_LOGS)
  );
  const [batchRuns, setBatchRuns] = useState<BatchInspectionSummary[]>([]);
  const [storageStats, setStorageStats] = useState<StorageUsageStats>(INITIAL_STORAGE_STATS);
  const [backendConnected, setBackendConnected] = useState(false);

  const [hydrated, setHydrated] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgressState | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Refs for fresh async reads without stale closures
  const inspectionsRef = useRef<InspectionRecord[]>(inspections);
  const syncQueueRef = useRef<SyncQueueItem[]>(syncQueue);
  const aiConfigRef = useRef<AiEngineConfig>(aiConfig);
  const auditLogsRef = useRef<AuditLogEntry[]>(auditLogs);
  const syncInFlightRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  inspectionsRef.current = inspections;
  syncQueueRef.current = syncQueue;
  aiConfigRef.current = aiConfig;
  auditLogsRef.current = auditLogs;

  const refreshStorageStats = useCallback(async (): Promise<StorageUsageStats> => {
    const stats = await getStorageUsageStats();
    setStorageStats(stats);
    return stats;
  }, []);

  // Hydrate persisted store slices safely via Zod Layer 1 parsers on mount
  useEffect(() => {
    let cancelled = false;

    async function hydrateFromStorage(): Promise<void> {
      try {
        const entries = await AsyncStorage.multiGet([
          STORAGE_KEYS.inspections,
          STORAGE_KEYS.assets,
          STORAGE_KEYS.checklists,
          STORAGE_KEYS.syncQueue,
          STORAGE_KEYS.aiConfig,
          STORAGE_KEYS.auditLogs,
          STORAGE_KEYS.batchRuns,
        ]);

        if (cancelled) return;

        const map = new Map<string, string | null>(entries);

        const nextInspections = safeParseStoredArray(
          map.get(STORAGE_KEYS.inspections),
          InspectionRecordSchema,
          cloneValue(SEED_INSPECTIONS)
        );
        const nextAssets = safeParseStoredArray(
          map.get(STORAGE_KEYS.assets),
          IndustrialAssetSchema,
          cloneValue(SEED_ASSETS)
        );
        const nextChecklists = safeParseChecklists(
          map.get(STORAGE_KEYS.checklists),
          cloneValue(SEED_CHECKLISTS)
        );
        const nextQueue = safeParseStoredArray(
          map.get(STORAGE_KEYS.syncQueue),
          SyncQueueItemSchema,
          cloneValue(SEED_SYNC_QUEUE)
        );
        const nextConfig = safeParseStoredObject(
          map.get(STORAGE_KEYS.aiConfig),
          AiEngineConfigSchema,
          cloneValue(DEFAULT_AI_CONFIG)
        );
        const nextAuditLogs = safeParseStoredArray(
          map.get(STORAGE_KEYS.auditLogs),
          AuditLogEntrySchema,
          cloneValue(SEED_AUDIT_LOGS)
        );
        const nextBatchRuns = safeParseStoredArray(
          map.get(STORAGE_KEYS.batchRuns),
          BatchInspectionSummarySchema,
          []
        );

        setInspections(nextInspections);
        setAssets(nextAssets);
        setChecklists(nextChecklists);
        setSyncQueue(nextQueue);
        setAiConfig(nextConfig);
        setAuditLogs(nextAuditLogs);
        setBatchRuns(nextBatchRuns);
      } catch {
        // Safe fallback to in-memory seed state when storage is unavailable
      } finally {
        if (!cancelled) {
          setHydrated(true);
          void refreshStorageStats();
        }
      }
    }

    void hydrateFromStorage();

    return () => {
      cancelled = true;
    };
  }, [refreshStorageStats]);

  // Persist slices safely after initial hydration completes
  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEYS.inspections, JSON.stringify(inspections))
      .then(() => refreshStorageStats())
      .catch(() => {});
  }, [hydrated, inspections, refreshStorageStats]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEYS.assets, JSON.stringify(assets)).catch(() => {});
  }, [hydrated, assets]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEYS.checklists, JSON.stringify(checklists)).catch(() => {});
  }, [hydrated, checklists]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEYS.syncQueue, JSON.stringify(syncQueue)).catch(() => {});
  }, [hydrated, syncQueue]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEYS.aiConfig, JSON.stringify(aiConfig)).catch(() => {});
  }, [hydrated, aiConfig]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEYS.auditLogs, JSON.stringify(auditLogs)).catch(() => {});
  }, [hydrated, auditLogs]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEYS.batchRuns, JSON.stringify(batchRuns)).catch(() => {});
  }, [hydrated, batchRuns]);

  // Cleanup toast timer on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (title: string, description?: string, variant: ToastVariant = 'default') => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      const nextToast: ToastMessage = {
        id: `toast-${Date.now().toString(36)}`,
        title,
        description,
        variant,
      };
      setToast(nextToast);
      toastTimerRef.current = setTimeout(() => {
        setToast((current) => (current?.id === nextToast.id ? null : current));
        toastTimerRef.current = null;
      }, 4000);
    },
    []
  );

  // Immutable Audit Trail Helper
  const appendAuditLog = useCallback((entry: AppendAuditLogInput): AuditLogEntry => {
    const cfg = aiConfigRef.current;
    const nextEntry: AuditLogEntry = {
      id: `aud-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)
        .toString(36)
        .padStart(2, '0')}`,
      timestamp: new Date().toISOString(),
      actorName: entry.actorName?.trim() || cfg.inspectorName || 'QC Engineer',
      actorRole: entry.actorRole ?? cfg.activeRole ?? 'qa_lead',
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      targetCode: entry.targetCode,
      summary: entry.summary,
    };

    setAuditLogs((prev) => [nextEntry, ...prev].slice(0, MAX_AUDIT_LOG_ENTRIES));
    return nextEntry;
  }, []);

  // Action 1: Add Inspection & recalculate asset metrics + offline sync queue + audit log
  const addInspection = useCallback(
    (record: InspectionRecord): InspectionRecord => {
      const cfg = aiConfigRef.current;
      const offline = cfg.offlineMode;
      const nowIso = new Date().toISOString();

      const sanitizedDefects = record.defects.map((defect) => ({
        ...defect,
        bbox: sanitizeBoundingBox(defect.bbox),
      }));

      const finalRecord: InspectionRecord = {
        ...record,
        defects: sanitizedDefects,
        createdAt: record.createdAt || nowIso,
        signedByRole: record.signedByRole ?? cfg.activeRole,
        scaleMmWidth: record.scaleMmWidth ?? cfg.scaleMmWidth,
        synced: offline ? false : record.synced ?? true,
        syncedAt: offline ? undefined : record.syncedAt ?? nowIso,
      };

      setInspections((prev) => [finalRecord, ...prev]);

      if (offline || !finalRecord.synced) {
        const queueEntry: SyncQueueItem = {
          id: `sync-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
          inspectionId: finalRecord.id,
          inspectionCode: finalRecord.code,
          action: 'create_inspection',
          createdAt: finalRecord.createdAt,
          status: 'queued',
          retryCount: 0,
        };
        setSyncQueue((prev) => [queueEntry, ...prev]);
      }

      const activeDefects = finalRecord.defects.filter((d) => d.reviewState !== 'rejected');
      const resolved = isNcrClosed(finalRecord.ncrStatus);
      const addedOpenDefects = resolved ? 0 : activeDefects.length;

      setAssets((prevAssets) =>
        prevAssets.map((asset) => {
          if (asset.id !== finalRecord.assetId) return asset;

          const nextTotalInspections = asset.totalInspections + 1;
          const nextOpenDefects = Math.max(0, asset.openDefects + addedOpenDefects);

          let nextHealthScore = asset.healthScore;
          if (finalRecord.status === 'pass' && addedOpenDefects === 0) {
            nextHealthScore = clamp(asset.healthScore + 2, 15, 100);
          } else if (addedOpenDefects > 0) {
            const penalty = activeDefects.reduce((acc, d) => {
              if (d.severity === 'critical') return acc + 14;
              if (d.severity === 'major') return acc + 8;
              return acc + 4;
            }, 0);
            nextHealthScore = clamp(asset.healthScore - Math.min(30, penalty), 15, 100);
          }

          const hasOpenCritical =
            !resolved && activeDefects.some((d) => d.severity === 'critical');

          return {
            ...asset,
            totalInspections: nextTotalInspections,
            openDefects: nextOpenDefects,
            lastInspectedAt: finalRecord.createdAt,
            healthScore: Math.round(nextHealthScore),
            status: deriveAssetStatus(nextHealthScore, nextOpenDefects, hasOpenCritical),
          };
        })
      );

      appendAuditLog({
        action: 'inspection_created',
        targetType: 'inspection',
        targetId: finalRecord.id,
        targetCode: finalRecord.code,
        actorName: finalRecord.inspectorName,
        actorRole: finalRecord.signedByRole,
        summary: `Logged ${finalRecord.status.toUpperCase()} inspection for ${finalRecord.assetCode} with ${activeDefects.length} active defect(s)${
          offline ? ' (queued offline)' : ''
        }.`,
      });

      return finalRecord;
    },
    [appendAuditLog]
  );

  // Action 2: Human-in-the-Loop Defect Review (confirm / reject / pending override)
  const updateDefectReview = useCallback(
    (
      inspectionId: string,
      defectId: string,
      reviewState: DefectReviewState,
      note?: string
    ) => {
      const targetRecord = inspectionsRef.current.find((r) => r.id === inspectionId);
      if (!targetRecord) return;

      const targetDefect = targetRecord.defects.find((d) => d.id === defectId);
      if (!targetDefect) return;

      const wasActive = targetDefect.reviewState !== 'rejected';
      const isNowActive = reviewState !== 'rejected';
      const recordWasClosed = isNcrClosed(targetRecord.ncrStatus);

      setInspections((prev) =>
        prev.map((record) => {
          if (record.id !== inspectionId) return record;

          const updatedDefects = record.defects.map((defect) =>
            defect.id === defectId
              ? {
                  ...defect,
                  reviewState,
                  inspectorNote: note !== undefined ? note : defect.inspectorNote,
                }
              : defect
          );

          const activeDefects = updatedDefects.filter((d) => d.reviewState !== 'rejected');
          const hasRequiredChecklistFail = record.checklistResults.some(
            (item) => item.required && item.passed === false
          );

          let nextStatus = record.status;
          let nextDisposition = record.disposition;
          let nextNcrStatus = record.ncrStatus;

          if (activeDefects.length === 0) {
            nextStatus = hasRequiredChecklistFail ? 'review' : 'pass';
            nextDisposition = hasRequiredChecklistFail ? 'rework_required' : 'approve_lot';
            if (nextNcrStatus && !isNcrClosed(nextNcrStatus)) {
              nextNcrStatus = 'verified';
            }
          } else {
            const outcome = deriveInspectionOutcome(updatedDefects);
            nextStatus = outcome.status;
            nextDisposition = outcome.disposition;
            if (nextStatus === 'fail' && !nextNcrStatus) {
              nextNcrStatus = 'open';
            } else if (nextStatus === 'review' && nextNcrStatus === 'verified') {
              nextNcrStatus = 'in_progress';
            }
          }

          return {
            ...record,
            defects: updatedDefects,
            status: nextStatus,
            disposition: nextDisposition,
            ncrStatus: nextNcrStatus,
          };
        })
      );

      if (!recordWasClosed && wasActive !== isNowActive) {
        const deltaOpen = isNowActive ? 1 : -1;
        const scoreAdjust =
          targetDefect.severity === 'critical'
            ? 10
            : targetDefect.severity === 'major'
            ? 6
            : 3;
        const deltaHealth = isNowActive ? -scoreAdjust : scoreAdjust;

        setAssets((prevAssets) =>
          prevAssets.map((asset) => {
            if (asset.id !== targetRecord.assetId) return asset;
            const nextOpenDefects = Math.max(0, asset.openDefects + deltaOpen);
            const nextHealthScore = clamp(asset.healthScore + deltaHealth, 15, 100);
            const hasRemainingCritical = targetRecord.defects.some((d) => {
              const effState = d.id === defectId ? reviewState : d.reviewState;
              return effState !== 'rejected' && d.severity === 'critical';
            });
            return {
              ...asset,
              openDefects: nextOpenDefects,
              healthScore: Math.round(nextHealthScore),
              status: deriveAssetStatus(nextHealthScore, nextOpenDefects, hasRemainingCritical),
            };
          })
        );
      }

      if (reviewState === 'confirmed' || reviewState === 'rejected') {
        appendAuditLog({
          action: reviewState === 'confirmed' ? 'defect_confirmed' : 'defect_rejected',
          targetType: 'inspection',
          targetId: targetRecord.id,
          targetCode: targetRecord.code,
          summary: `${reviewState === 'confirmed' ? 'Confirmed' : 'Rejected (FP)'} defect "${targetDefect.label}" (${targetDefect.isoCode})${
            note?.trim() ? ` — ${note.trim()}` : '.'
          }`,
        });
      }
    },
    [appendAuditLog]
  );

  // Action 2b: Manual Inspector Defect Override (adds manual HITL defect box)
  const addManualDefect = useCallback(
    (
      inspectionId: string,
      defect: Omit<DetectedDefect, 'id' | 'reviewState' | 'isManual'>
    ) => {
      const targetRecord = inspectionsRef.current.find((r) => r.id === inspectionId);
      if (!targetRecord) return;

      const manualEntry: DetectedDefect = {
        ...defect,
        bbox: sanitizeBoundingBox(defect.bbox),
        id: `man-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
        reviewState: 'confirmed',
        isManual: true,
      };

      setInspections((prev) =>
        prev.map((record) => {
          if (record.id !== inspectionId) return record;
          const updatedDefects = [...record.defects, manualEntry];
          const outcome = deriveInspectionOutcome(updatedDefects);
          return {
            ...record,
            defects: updatedDefects,
            status: outcome.status,
            disposition: outcome.disposition,
            ncrStatus: record.ncrStatus ?? (outcome.status === 'pass' ? undefined : 'open'),
          };
        })
      );

      if (!isNcrClosed(targetRecord.ncrStatus)) {
        const penalty =
          manualEntry.severity === 'critical' ? 12 : manualEntry.severity === 'major' ? 7 : 3;
        setAssets((prevAssets) =>
          prevAssets.map((asset) => {
            if (asset.id !== targetRecord.assetId) return asset;
            const nextOpenDefects = asset.openDefects + 1;
            const nextHealthScore = clamp(asset.healthScore - penalty, 15, 100);
            return {
              ...asset,
              openDefects: nextOpenDefects,
              healthScore: Math.round(nextHealthScore),
              status: deriveAssetStatus(
                nextHealthScore,
                nextOpenDefects,
                manualEntry.severity === 'critical'
              ),
            };
          })
        );
      }

      appendAuditLog({
        action: 'defect_manual_added',
        targetType: 'inspection',
        targetId: targetRecord.id,
        targetCode: targetRecord.code,
        summary: `Added manual ${manualEntry.severity.toUpperCase()} annotation "${manualEntry.label}" (${manualEntry.isoCode}).`,
      });
    },
    [appendAuditLog]
  );

  // Action 2c: Interactive Bounding Box Coordinate Edit (v2.0 Pro Workbench)
  const updateDefectBbox = useCallback(
    (inspectionId: string, defectId: string, bbox: BoundingBox) => {
      const targetRecord = inspectionsRef.current.find((r) => r.id === inspectionId);
      if (!targetRecord) return;

      const targetDefect = targetRecord.defects.find((d) => d.id === defectId);
      if (!targetDefect) return;

      const safeBox = sanitizeBoundingBox(bbox);

      setInspections((prev) =>
        prev.map((record) => {
          if (record.id !== inspectionId) return record;
          return {
            ...record,
            defects: record.defects.map((defect) =>
              defect.id === defectId ? { ...defect, bbox: safeBox } : defect
            ),
          };
        })
      );

      appendAuditLog({
        action: 'defect_bbox_edited',
        targetType: 'inspection',
        targetId: targetRecord.id,
        targetCode: targetRecord.code,
        summary: `Adjusted bounding box for "${targetDefect.label}" to x:${(safeBox.x * 100).toFixed(1)}% y:${(safeBox.y * 100).toFixed(1)}% (${(safeBox.width * 100).toFixed(1)}%×${(safeBox.height * 100).toFixed(1)}%).`,
      });
    },
    [appendAuditLog]
  );

  // Action 2d: Attach 5-Why / 8D CAPA Report to Inspection Record
  const attachCapaReport = useCallback(
    (inspectionId: string, capa: CapaReport) => {
      const targetRecord = inspectionsRef.current.find((r) => r.id === inspectionId);
      if (!targetRecord) return;

      setInspections((prev) =>
        prev.map((record) =>
          record.id === inspectionId ? { ...record, capaReport: capa } : record
        )
      );

      appendAuditLog({
        action: 'capa_generated',
        targetType: 'inspection',
        targetId: targetRecord.id,
        targetCode: targetRecord.code,
        summary: `Attached 5-Why & 8D CAPA report (${capa.isoClause}, due ${capa.targetDueDate}, source: ${capa.source}).`,
      });
    },
    [appendAuditLog]
  );

  // Action 3: NCR Lifecycle Update (open -> in_progress -> resolved -> verified)
  const updateNcrStatus = useCallback(
    (inspectionId: string, ncrStatus: NcrStatus, note?: string) => {
      const targetRecord = inspectionsRef.current.find((r) => r.id === inspectionId);
      if (!targetRecord) return;

      const wasClosed = isNcrClosed(targetRecord.ncrStatus);
      const willBeClosed = isNcrClosed(ncrStatus);
      const activeCount = countActiveDefects(targetRecord.defects);
      const offline = aiConfigRef.current.offlineMode;

      setInspections((prev) =>
        prev.map((record) => {
          if (record.id !== inspectionId) return record;
          const trimmedNote = note?.trim();
          const nextSummary = trimmedNote
            ? record.summaryNote
              ? `${record.summaryNote}\n[NCR ${ncrStatus.toUpperCase()}] ${trimmedNote}`
              : `[NCR ${ncrStatus.toUpperCase()}] ${trimmedNote}`
            : record.summaryNote;

          return {
            ...record,
            ncrStatus,
            summaryNote: nextSummary,
            synced: offline ? false : record.synced,
            syncedAt: offline ? undefined : record.syncedAt,
          };
        })
      );

      if (offline) {
        setSyncQueue((prev) => {
          const alreadyQueued = prev.some(
            (q) =>
              q.inspectionId === inspectionId &&
              q.action === 'update_ncr' &&
              (q.status === 'queued' || q.status === 'failed')
          );
          if (alreadyQueued) return prev;
          const nextItem: SyncQueueItem = {
            id: `sync-ncr-${Date.now().toString(36)}`,
            inspectionId,
            inspectionCode: targetRecord.code,
            action: 'update_ncr',
            createdAt: new Date().toISOString(),
            status: 'queued',
            retryCount: 0,
          };
          return [nextItem, ...prev];
        });
      }

      if (wasClosed !== willBeClosed && activeCount > 0) {
        setAssets((prevAssets) =>
          prevAssets.map((asset) => {
            if (asset.id !== targetRecord.assetId) return asset;
            const nextOpenDefects = willBeClosed
              ? Math.max(0, asset.openDefects - activeCount)
              : asset.openDefects + activeCount;
            const healthDelta = willBeClosed
              ? nextOpenDefects === 0
                ? 14
                : 9
              : -10;
            const nextHealthScore = clamp(asset.healthScore + healthDelta, 15, 98);
            const hasOpenCritical =
              !willBeClosed &&
              targetRecord.defects.some(
                (d) => d.reviewState !== 'rejected' && d.severity === 'critical'
              );
            return {
              ...asset,
              openDefects: nextOpenDefects,
              healthScore: Math.round(nextHealthScore),
              status: deriveAssetStatus(nextHealthScore, nextOpenDefects, hasOpenCritical),
            };
          })
        );
      }

      appendAuditLog({
        action: 'ncr_updated',
        targetType: 'inspection',
        targetId: targetRecord.id,
        targetCode: targetRecord.code,
        summary: `Updated NCR status from "${targetRecord.ncrStatus ?? 'none'}" to "${ncrStatus}"${
          note?.trim() ? ` — ${note.trim()}` : '.'
        }`,
      });
    },
    [appendAuditLog]
  );

  // Action 3b: Record Batch AQL Lot Inspection Summary
  const addBatchRun = useCallback(
    (batch: BatchInspectionSummary) => {
      setBatchRuns((prev) => [batch, ...prev].slice(0, MAX_BATCH_RUNS));
      appendAuditLog({
        action: 'batch_completed',
        targetType: 'batch',
        targetId: batch.id,
        targetCode: batch.lotCode,
        summary: `Completed Batch AQL ${batch.aqlLevel} lot inspection (${batch.passedCount}/${batch.sampleSize} passed, Ac=${batch.acceptLimit}) -> ${batch.lotDecision}.`,
      });
    },
    [appendAuditLog]
  );

  // Action 4: Update AI Engine Config & Workspace Preferences
  const updateAiConfig = useCallback((partial: Partial<AiEngineConfig>) => {
    setAiConfig((prev) => {
      const next: AiEngineConfig = {
        ...prev,
        ...partial,
      };
      if (typeof partial.confidenceThreshold === 'number') {
        next.confidenceThreshold = clamp(partial.confidenceThreshold, 0.3, 0.99);
      }
      if (typeof partial.iouThreshold === 'number') {
        next.iouThreshold = clamp(partial.iouThreshold, 0.1, 0.95);
      }
      if (typeof partial.scaleMmWidth === 'number') {
        next.scaleMmWidth = clamp(partial.scaleMmWidth, 10, 5000);
      }
      return next;
    });
  }, []);

  // Action 4b: Switch Active RBAC Role with Audit Log
  const setActiveRole = useCallback(
    (role: UserRole) => {
      const previous = aiConfigRef.current.activeRole;
      if (previous === role) return;

      setAiConfig((prev) => ({
        ...prev,
        activeRole: role,
      }));

      appendAuditLog({
        action: 'role_switched',
        targetType: 'system',
        targetId: 'rbac-session',
        targetCode: role.toUpperCase(),
        actorRole: role,
        summary: `Switched active RBAC persona from "${previous}" to "${role}".`,
      });
    },
    [appendAuditLog]
  );

  // Action 4c: Ping Live Vision & Sync Backend Health
  const checkBackendHealth = useCallback(
    async (urlOverride?: string): Promise<BackendHealthResult> => {
      const targetUrl = urlOverride ?? aiConfigRef.current.backendUrl;
      const result = await pingLiveBackend(targetUrl);
      setBackendConnected(result.ok);
      return result;
    },
    []
  );

  // Action 5: Offline-First Batched Sync Queue Processor (Live Backend HTTP OR Local Simulation)
  const syncOfflineQueue = useCallback(async (): Promise<SyncBatchSummary> => {
    if (syncInFlightRef.current) {
      return { syncedCount: 0, failedCount: 0 };
    }

    const existingQueuedIds = new Set(
      syncQueueRef.current
        .filter((q) => q.status === 'queued' || q.status === 'failed')
        .map((q) => q.inspectionId)
    );
    const orphanUnsynced: SyncQueueItem[] = inspectionsRef.current
      .filter((insp) => !insp.synced && !existingQueuedIds.has(insp.id))
      .map((insp) => ({
        id: `sync-auto-${insp.id}`,
        inspectionId: insp.id,
        inspectionCode: insp.code,
        action: 'create_inspection' as const,
        createdAt: insp.createdAt,
        status: 'queued' as const,
        retryCount: 0,
      }));

    const pendingItems = [
      ...syncQueueRef.current.filter((q) => q.status === 'queued' || q.status === 'failed'),
      ...orphanUnsynced,
    ];

    if (orphanUnsynced.length > 0) {
      setSyncQueue((prev) => [...orphanUnsynced, ...prev]);
    }

    if (pendingItems.length === 0) {
      return { syncedCount: 0, failedCount: 0 };
    }

    syncInFlightRef.current = true;
    setIsSyncing(true);

    const cfg = aiConfigRef.current;
    const useLiveBackend = Boolean(cfg.useLiveBackendSync && cfg.backendUrl?.trim());
    let syncedCount = 0;
    let failedCount = 0;
    let summaryMessage: string | undefined;

    try {
      if (useLiveBackend) {
        const base = cfg.backendUrl.trim().replace(/\/+$/, '');
        const pendingIdSet = new Set(pendingItems.map((p) => p.inspectionId));
        const recordsToUpload = inspectionsRef.current.filter((r) => pendingIdSet.has(r.id));

        setSyncProgress({
          current: 1,
          total: pendingItems.length,
          currentCode: pendingItems[0]?.inspectionCode,
        });

        setSyncQueue((prev) =>
          prev.map((q) =>
            pendingItems.some((p) => p.id === q.id)
              ? { ...q, status: 'syncing', lastError: undefined }
              : q
          )
        );

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
          const res = await fetch(`${base}/api/v1/inspections/sync`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              inspections: recordsToUpload,
              auditLogs: auditLogsRef.current.slice(0, 30),
            }),
            signal: controller.signal,
          });
          clearTimeout(timer);

          if (!res.ok) {
            throw new Error(`HTTP ${res.status} from ${base}/api/v1/inspections/sync`);
          }

          const payload = (await res.json()) as {
            ok?: boolean;
            serverTimestamp?: string;
            syncedIds?: string[];
          };
          const syncedAt = payload.serverTimestamp || new Date().toISOString();

          setBackendConnected(true);
          setInspections((prev) =>
            prev.map((insp) =>
              pendingIdSet.has(insp.id) ? { ...insp, synced: true, syncedAt } : insp
            )
          );
          setSyncQueue((prev) =>
            prev.map((q) =>
              pendingItems.some((p) => p.id === q.id)
                ? { ...q, status: 'synced', lastError: undefined }
                : q
            )
          );

          syncedCount = pendingItems.length;
          summaryMessage = `Synced ${syncedCount} record(s) to live backend (${base}).`;
        } catch (error) {
          clearTimeout(timer);
          const detail = error instanceof Error ? error.message : 'Backend unreachable';
          setBackendConnected(false);
          setSyncQueue((prev) =>
            prev.map((q) =>
              pendingItems.some((p) => p.id === q.id)
                ? {
                    ...q,
                    status: 'failed',
                    retryCount: q.retryCount + 1,
                    lastError: `Live sync failed: ${detail}`,
                  }
                : q
            )
          );
          failedCount = pendingItems.length;
          summaryMessage = `Live backend sync failed (${detail}). Items kept safely in offline queue for retry.`;
        }
      } else {
        // Offline-first simulated batched cloud upload with per-item progress
        for (let i = 0; i < pendingItems.length; i += 1) {
          const item = pendingItems[i];
          setSyncProgress({
            current: i + 1,
            total: pendingItems.length,
            currentCode: item.inspectionCode,
          });

          setSyncQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: 'syncing', lastError: undefined } : q
            )
          );

          await delay(240 + Math.floor(Math.random() * 160));

          const syncedAt = new Date().toISOString();

          setInspections((prev) =>
            prev.map((insp) =>
              insp.id === item.inspectionId ? { ...insp, synced: true, syncedAt } : insp
            )
          );

          setSyncQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: 'synced', lastError: undefined } : q
            )
          );

          syncedCount += 1;
        }
        summaryMessage = `Synchronized ${syncedCount} queued inspection record(s).`;
      }

      if (syncedCount > 0) {
        appendAuditLog({
          action: 'sync_completed',
          targetType: 'system',
          targetId: 'offline-sync-queue',
          targetCode: `SYNC-${syncedCount}`,
          summary:
            summaryMessage ??
            `Synchronized ${syncedCount} offline inspection record(s) cleanly.`,
        });
      }
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
      setSyncProgress(null);
    }

    return {
      syncedCount,
      failedCount,
      liveBackendUsed: useLiveBackend,
      message: summaryMessage,
    };
  }, [appendAuditLog]);

  const clearSyncedQueue = useCallback(() => {
    setSyncQueue((prev) => prev.filter((item) => item.status !== 'synced'));
  }, []);

  // Action 6: Reset Demo Data cleanly
  const resetDemoData = useCallback(async (): Promise<void> => {
    try {
      await AsyncStorage.multiRemove(Object.values(STORAGE_KEYS));
    } catch {
      // Proceed with in-memory reset even if storage clear throws
    }
    setInspections(cloneValue(SEED_INSPECTIONS));
    setAssets(cloneValue(SEED_ASSETS));
    setChecklists(cloneValue(SEED_CHECKLISTS));
    setSyncQueue(cloneValue(SEED_SYNC_QUEUE));
    setAiConfig(cloneValue(DEFAULT_AI_CONFIG));
    setAuditLogs(cloneValue(SEED_AUDIT_LOGS));
    setBatchRuns([]);
    setBackendConnected(false);
    void refreshStorageStats();
    showToast(
      'Demo dataset restored',
      'Reset 12 inspections, 8 assets, 4 SOP checklists, 7 audit logs, and default Edge CV config.',
      'info'
    );
  }, [refreshStorageStats, showToast]);

  // Entity Lookup Selectors
  const getInspectionById = useCallback(
    (id: string) => inspections.find((item) => item.id === id),
    [inspections]
  );

  const getAssetById = useCallback(
    (id: string) => assets.find((item) => item.id === id),
    [assets]
  );

  const getChecklistById = useCallback(
    (id: string) => checklists.find((item) => item.id === id),
    [checklists]
  );

  const getPlantById = useCallback(
    (id: string) => SEED_PLANTS.find((item) => item.id === id),
    []
  );

  const permissions = useMemo<RolePermissions>(
    () => getRolePermissions(aiConfig.activeRole ?? 'qa_lead'),
    [aiConfig.activeRole]
  );

  const value = useMemo<InspectionStoreValue>(
    () => ({
      inspections,
      assets,
      checklists,
      plants: SEED_PLANTS,
      specimens: SAMPLE_SPECIMENS,
      syncQueue,
      aiConfig,
      auditLogs,
      batchRuns,
      storageStats,
      backendConnected,
      permissions,
      hydrated,
      isSyncing,
      syncProgress,
      toast,
      addInspection,
      updateDefectReview,
      addManualDefect,
      updateDefectBbox,
      attachCapaReport,
      updateNcrStatus,
      addBatchRun,
      updateAiConfig,
      setActiveRole,
      syncOfflineQueue,
      clearSyncedQueue,
      resetDemoData,
      refreshStorageStats,
      checkBackendHealth,
      appendAuditLog,
      showToast,
      dismissToast,
      getInspectionById,
      getAssetById,
      getChecklistById,
      getPlantById,
    }),
    [
      inspections,
      assets,
      checklists,
      syncQueue,
      aiConfig,
      auditLogs,
      batchRuns,
      storageStats,
      backendConnected,
      permissions,
      hydrated,
      isSyncing,
      syncProgress,
      toast,
      addInspection,
      updateDefectReview,
      addManualDefect,
      updateDefectBbox,
      attachCapaReport,
      updateNcrStatus,
      addBatchRun,
      updateAiConfig,
      setActiveRole,
      syncOfflineQueue,
      clearSyncedQueue,
      resetDemoData,
      refreshStorageStats,
      checkBackendHealth,
      appendAuditLog,
      showToast,
      dismissToast,
      getInspectionById,
      getAssetById,
      getChecklistById,
      getPlantById,
    ]
  );

  return (
    <InspectionContext.Provider value={value}>
      {children}
    </InspectionContext.Provider>
  );
}

/**
 * Primary state store hook for InspectAI screens.
 */
export function useInspectionStore(): InspectionStoreValue {
  const ctx = useContext(InspectionContext);
  if (!ctx) {
    throw new Error('useInspectionStore must be used inside an <InspectionProvider>.');
  }
  return ctx;
}

// ============================================================================
// Derived Analytics Selector Hook
// ============================================================================

/**
 * Computes plant-filtered operational KPIs, 7-day trend buckets, defect Pareto distribution,
 * and AI-Human agreement rate dynamically from live inspection state.
 */
export function useInspectionAnalytics(plantIdOverride?: string): InspectionAnalytics {
  const { inspections, assets, plants, syncQueue, aiConfig } = useInspectionStore();

  const activePlantId = plantIdOverride ?? aiConfig.selectedPlantId ?? 'all';

  return useMemo<InspectionAnalytics>(() => {
    const isAllPlants = !activePlantId || activePlantId === 'all';
    const plantObj = plants.find((p) => p.id === activePlantId);
    const plantName = isAllPlants ? 'All Plants (Global Fleet)' : plantObj?.name ?? activePlantId;

    const filteredInspections = isAllPlants
      ? inspections
      : inspections.filter((item) => item.plantId === activePlantId);
    const filteredAssets = isAllPlants
      ? assets
      : assets.filter((item) => item.plantId === activePlantId);

    const totalInspections = filteredInspections.length;
    const passCount = filteredInspections.filter((r) => r.status === 'pass').length;
    const failCount = filteredInspections.filter((r) => r.status === 'fail').length;
    const reviewCount = filteredInspections.filter((r) => r.status === 'review').length;
    const passRate = totalInspections > 0 ? round1((passCount / totalInspections) * 100) : 0;

    const todayKey = toLocalDateKey(new Date());
    const totalInspectedToday = filteredInspections.filter(
      (r) => toLocalDateKey(r.createdAt) === todayKey
    ).length;

    const openNcrCount = filteredInspections.filter(
      (r) => r.ncrStatus === 'open' || r.ncrStatus === 'in_progress'
    ).length;

    let criticalDefectCount = 0;
    let totalConfidence = 0;
    let totalInferenceMs = 0;
    let confirmedAiDefectsCount = 0;
    let rejectedAiDefectsCount = 0;

    const paretoCounts = new Map<
      DefectCategory,
      { count: number; maxSeverity: DefectSeverity }
    >();

    for (const record of filteredInspections) {
      totalConfidence += record.overallConfidence;
      totalInferenceMs += record.inferenceMs;

      for (const defect of record.defects) {
        if (!defect.isManual) {
          if (defect.reviewState === 'confirmed') confirmedAiDefectsCount += 1;
          if (defect.reviewState === 'rejected') rejectedAiDefectsCount += 1;
        }

        if (defect.reviewState === 'rejected') continue;

        if (defect.severity === 'critical' && !isNcrClosed(record.ncrStatus)) {
          criticalDefectCount += 1;
        }

        const existing = paretoCounts.get(defect.category);
        if (!existing) {
          paretoCounts.set(defect.category, { count: 1, maxSeverity: defect.severity });
        } else {
          existing.count += 1;
          if (SEVERITY_RANK[defect.severity] > SEVERITY_RANK[existing.maxSeverity]) {
            existing.maxSeverity = defect.severity;
          }
        }
      }
    }

    const avgConfidence =
      totalInspections > 0 ? Math.round((totalConfidence / totalInspections) * 1000) / 1000 : 0;
    const avgConfidencePercent = round1(avgConfidence * 100);
    const avgInferenceMs =
      totalInspections > 0 ? Math.round(totalInferenceMs / totalInspections) : 0;

    const reviewedAiDefectsCount = confirmedAiDefectsCount + rejectedAiDefectsCount;
    const aiHumanAgreementRate =
      reviewedAiDefectsCount > 0
        ? round1((confirmedAiDefectsCount / reviewedAiDefectsCount) * 100)
        : 100;

    const trendBuckets = new Map<string, TrendDayEntry>();
    const trend7Days: TrendDayEntry[] = [];
    const now = new Date();
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const dateKey = toLocalDateKey(d);
      const entry: TrendDayEntry = {
        dateKey,
        label: offset === 0 ? 'Today' : toWeekdayShort(d),
        pass: 0,
        fail: 0,
        review: 0,
        total: 0,
      };
      trendBuckets.set(dateKey, entry);
      trend7Days.push(entry);
    }

    for (const record of filteredInspections) {
      const key = toLocalDateKey(record.createdAt);
      const bucket = trendBuckets.get(key);
      if (!bucket) continue;
      if (record.status === 'pass') bucket.pass += 1;
      else if (record.status === 'fail') bucket.fail += 1;
      else bucket.review += 1;
      bucket.total += 1;
    }

    let totalActiveDefects = 0;
    for (const entry of paretoCounts.values()) {
      totalActiveDefects += entry.count;
    }

    const defectPareto: DefectParetoEntry[] = Array.from(paretoCounts.entries())
      .map(([category, info]) => ({
        category,
        label: CATEGORY_LABELS[category],
        count: info.count,
        percentage:
          totalActiveDefects > 0 ? round1((info.count / totalActiveDefects) * 100) : 0,
        severity: info.maxSeverity,
      }))
      .sort((a, b) => b.count - a.count);

    const filteredIds = new Set(filteredInspections.map((i) => i.id));
    const pendingFromQueue = syncQueue.filter(
      (q) =>
        (q.status === 'queued' || q.status === 'syncing' || q.status === 'failed') &&
        (isAllPlants || filteredIds.has(q.inspectionId))
    ).length;
    const unsyncedRecords = filteredInspections.filter((i) => !i.synced).length;
    const pendingSyncCount = Math.max(pendingFromQueue, unsyncedRecords);

    const fleetAvgHealth =
      filteredAssets.length > 0
        ? Math.round(
            filteredAssets.reduce((sum, a) => sum + a.healthScore, 0) / filteredAssets.length
          )
        : 100;

    return {
      totalInspections,
      passCount,
      failCount,
      reviewCount,
      passRate,
      totalInspectedToday,
      openNcrCount,
      criticalDefectCount,
      avgConfidence,
      avgConfidencePercent,
      avgInferenceMs,
      pendingSyncCount,
      fleetAvgHealth,
      trend7Days,
      defectPareto,
      aiHumanAgreementRate,
      reviewedAiDefectsCount,
      confirmedAiDefectsCount,
      rejectedAiDefectsCount,
      filteredByPlant: {
        plantId: activePlantId,
        plantName,
        inspections: filteredInspections,
        assets: filteredAssets,
      },
    };
  }, [inspections, assets, plants, syncQueue, activePlantId]);
}
