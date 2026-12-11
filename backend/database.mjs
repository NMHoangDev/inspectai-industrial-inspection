/**
 * InspectAI v2.0 — Atomic JSON-WAL Persistent Datastore (Zero External Dependencies)
 *
 * Guarantees crash-safe persistence at `backend/data/inspectai_db.json` via:
 *   1. Unique temp-file write + OS fsync flush (`fs.fsyncSync`)
 *   2. Atomic rename (`fs.renameSync`) with Windows transient-lock retry
 *   3. Automatic corrupt-file quarantine & clean bootstrap recovery
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_DB_PATH = path.join(__dirname, 'data', 'inspectai_db.json');

const MAX_AUDIT_LOGS = 2500;
const MAX_NCR_UPDATES = 1500;
const MAX_DATASET_EXPORTS = 500;

/**
 * Returns a clean initial database document.
 */
export function createInitialDbState() {
  const now = new Date().toISOString();
  return {
    schemaVersion: '2.0.0',
    createdAt: now,
    updatedAt: now,
    inspections: [],
    auditLogs: [],
    ncrUpdates: [],
    datasetExports: [],
    metrics: {
      totalPredictions: 0,
      totalSyncs: 0,
      totalCapaGenerated: 0,
      totalDatasetExports: 0,
      lastSyncAt: null,
      lastPredictAt: null,
    },
  };
}

/**
 * Normalizes a parsed DB object so missing fields from older schemas never throw.
 */
function normalizeDbState(raw) {
  const base = createInitialDbState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }

  return {
    schemaVersion: typeof raw.schemaVersion === 'string' ? raw.schemaVersion : base.schemaVersion,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : base.createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    inspections: Array.isArray(raw.inspections) ? raw.inspections : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
    ncrUpdates: Array.isArray(raw.ncrUpdates) ? raw.ncrUpdates : [],
    datasetExports: Array.isArray(raw.datasetExports) ? raw.datasetExports : [],
    metrics: {
      totalPredictions: Number(raw.metrics?.totalPredictions) || 0,
      totalSyncs: Number(raw.metrics?.totalSyncs) || 0,
      totalCapaGenerated: Number(raw.metrics?.totalCapaGenerated) || 0,
      totalDatasetExports: Number(raw.metrics?.totalDatasetExports) || 0,
      lastSyncAt: typeof raw.metrics?.lastSyncAt === 'string' ? raw.metrics.lastSyncAt : null,
      lastPredictAt: typeof raw.metrics?.lastPredictAt === 'string' ? raw.metrics.lastPredictAt : null,
    },
  };
}

/**
 * Atomically writes JSON to disk using write -> fsync -> rename.
 * Protects against torn writes and sudden power loss.
 */
function atomicWriteJsonSync(targetPath, data) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });

  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  const tmpName = `${path.basename(targetPath)}.${process.pid}.${crypto.randomUUID()}.wal.tmp`;
  const tmpPath = path.join(dir, tmpName);

  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o600);
    fs.writeSync(fd, serialized, 0, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    if (fd !== null) {
      fs.closeSync(fd);
    }
  }

  // Atomic rename with brief retry for transient Windows AV/indexer file handles
  let lastError = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      fs.renameSync(tmpPath, targetPath);
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      const code = err && typeof err === 'object' ? err.code : '';
      if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') {
        break;
      }
      // Synchronous micro-wait (~15ms) via Atomics.wait
      const sab = new Int32Array(new SharedArrayBuffer(4));
      Atomics.wait(sab, 0, 0, 15 * (attempt + 1));
    }
  }

  if (lastError) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // ignore cleanup error
    }
    throw lastError;
  }
}

/**
 * Counts confirmed, pending, rejected, and total defects across inspections.
 */
function computeDefectCounters(inspections) {
  let confirmedDefects = 0;
  let pendingDefects = 0;
  let rejectedDefects = 0;
  let totalDefects = 0;

  for (const rec of inspections) {
    const defects = Array.isArray(rec?.defects) ? rec.defects : [];
    for (const d of defects) {
      totalDefects += 1;
      const state = d?.reviewState;
      if (state === 'confirmed') {
        confirmedDefects += 1;
      } else if (state === 'rejected') {
        rejectedDefects += 1;
      } else {
        pendingDefects += 1;
      }
    }
  }

  return { confirmedDefects, pendingDefects, rejectedDefects, totalDefects };
}

/**
 * Creates a datastore instance backed by an atomic JSON-WAL file.
 */
export function createDatabase(dbPath = process.env.INSPECTAI_DB_PATH || DEFAULT_DB_PATH) {
  const resolvedPath = path.resolve(dbPath);
  let state = null;

  function ensureLoaded() {
    if (state !== null) {
      return state;
    }

    const dir = path.dirname(resolvedPath);
    fs.mkdirSync(dir, { recursive: true });

    if (!fs.existsSync(resolvedPath)) {
      state = createInitialDbState();
      atomicWriteJsonSync(resolvedPath, state);
      return state;
    }

    try {
      const rawText = fs.readFileSync(resolvedPath, 'utf8');
      if (!rawText.trim()) {
        state = createInitialDbState();
        atomicWriteJsonSync(resolvedPath, state);
        return state;
      }
      const parsed = JSON.parse(rawText);
      state = normalizeDbState(parsed);
      return state;
    } catch {
      // Quarantine corrupted DB file before re-initializing cleanly
      try {
        const backupPath = `${resolvedPath}.corrupt.${Date.now()}.json`;
        fs.copyFileSync(resolvedPath, backupPath);
      } catch {
        // ignore backup failure
      }
      state = createInitialDbState();
      atomicWriteJsonSync(resolvedPath, state);
      return state;
    }
  }

  function persist() {
    const current = ensureLoaded();
    current.updatedAt = new Date().toISOString();
    atomicWriteJsonSync(resolvedPath, current);
    return current;
  }

  function getStats() {
    const current = ensureLoaded();
    const defectCounters = computeDefectCounters(current.inspections);
    return {
      inspections: current.inspections.length,
      confirmedDefects: defectCounters.confirmedDefects,
      pendingDefects: defectCounters.pendingDefects,
      rejectedDefects: defectCounters.rejectedDefects,
      totalDefects: defectCounters.totalDefects,
      auditLogs: current.auditLogs.length,
      ncrUpdates: current.ncrUpdates.length,
      datasetExports: current.datasetExports.length,
    };
  }

  function listInspections(filters = {}) {
    const current = ensureLoaded();
    let list = [...current.inspections];

    if (filters.plantId) {
      list = list.filter((item) => item?.plantId === filters.plantId);
    }
    if (filters.status) {
      list = list.filter((item) => item?.status === filters.status);
    }
    if (filters.assetId) {
      list = list.filter((item) => item?.assetId === filters.assetId);
    }

    list.sort((a, b) => {
      const ta = Date.parse(a?.createdAt ?? '') || 0;
      const tb = Date.parse(b?.createdAt ?? '') || 0;
      return tb - ta;
    });

    if (Number.isInteger(filters.limit) && filters.limit > 0) {
      return list.slice(0, filters.limit);
    }
    return list;
  }

  function getInspectionById(id) {
    if (!id) return null;
    const current = ensureLoaded();
    return current.inspections.find((item) => item?.id === id) ?? null;
  }

  /**
   * Idempotently upserts inspection records by `id` and tracks NCR status transitions.
   */
  function upsertInspections(records, meta = {}) {
    const current = ensureLoaded();
    const now = new Date().toISOString();
    const indexById = new Map();

    for (let i = 0; i < current.inspections.length; i += 1) {
      const existingId = current.inspections[i]?.id;
      if (existingId) {
        indexById.set(existingId, i);
      }
    }

    const syncedIds = [];
    let insertedCount = 0;
    let updatedCount = 0;

    for (const rawRecord of records) {
      if (!rawRecord || typeof rawRecord !== 'object') continue;
      const recordId =
        typeof rawRecord.id === 'string' && rawRecord.id.trim()
          ? rawRecord.id.trim()
          : `insp-${crypto.randomUUID().slice(0, 12)}`;

      const normalizedRecord = {
        ...rawRecord,
        id: recordId,
        code:
          typeof rawRecord.code === 'string' && rawRecord.code.trim()
            ? rawRecord.code.trim()
            : `INS-${recordId.slice(-6).toUpperCase()}`,
        defects: Array.isArray(rawRecord.defects) ? rawRecord.defects : [],
        checklistResults: Array.isArray(rawRecord.checklistResults)
          ? rawRecord.checklistResults
          : [],
        synced: true,
        syncedAt: now,
      };

      if (indexById.has(recordId)) {
        const idx = indexById.get(recordId);
        const previous = current.inspections[idx];
        // Record NCR transition audit if ncrStatus changed
        if (
          normalizedRecord.ncrStatus &&
          previous?.ncrStatus !== normalizedRecord.ncrStatus
        ) {
          current.ncrUpdates.unshift({
            id: `ncr-${crypto.randomUUID().slice(0, 10)}`,
            inspectionId: recordId,
            inspectionCode: normalizedRecord.code,
            previousStatus: previous?.ncrStatus ?? null,
            newStatus: normalizedRecord.ncrStatus,
            updatedBy: meta.actorName || normalizedRecord.inspectorName || 'System Sync',
            updatedAt: now,
          });
        }
        current.inspections[idx] = {
          ...previous,
          ...normalizedRecord,
        };
        updatedCount += 1;
      } else {
        if (normalizedRecord.ncrStatus) {
          current.ncrUpdates.unshift({
            id: `ncr-${crypto.randomUUID().slice(0, 10)}`,
            inspectionId: recordId,
            inspectionCode: normalizedRecord.code,
            previousStatus: null,
            newStatus: normalizedRecord.ncrStatus,
            updatedBy: meta.actorName || normalizedRecord.inspectorName || 'System Sync',
            updatedAt: now,
          });
        }
        current.inspections.unshift(normalizedRecord);
        indexById.set(recordId, 0);
        // Rebuild map offsets cleanly only if multiple inserts occur
        for (let k = 0; k < current.inspections.length; k += 1) {
          if (current.inspections[k]?.id) {
            indexById.set(current.inspections[k].id, k);
          }
        }
        insertedCount += 1;
      }

      syncedIds.push(recordId);
    }

    if (current.ncrUpdates.length > MAX_NCR_UPDATES) {
      current.ncrUpdates = current.ncrUpdates.slice(0, MAX_NCR_UPDATES);
    }

    current.metrics.totalSyncs += 1;
    current.metrics.lastSyncAt = now;
    persist();

    return {
      syncedIds,
      insertedCount,
      updatedCount,
      totalStored: current.inspections.length,
      serverTimestamp: now,
    };
  }

  /**
   * Attaches a generated CAPA report to an existing stored inspection if present.
   */
  function attachCapaToInspection(inspectionId, capaReport) {
    const current = ensureLoaded();
    let attached = false;
    if (inspectionId) {
      const found = current.inspections.find((item) => item?.id === inspectionId);
      if (found) {
        found.capaReport = capaReport;
        attached = true;
      }
    }
    current.metrics.totalCapaGenerated += 1;
    persist();
    return attached;
  }

  function listAuditLogs(filters = {}) {
    const current = ensureLoaded();
    let logs = [...current.auditLogs];

    if (filters.action) {
      logs = logs.filter((entry) => entry?.action === filters.action);
    }
    if (filters.targetType) {
      logs = logs.filter((entry) => entry?.targetType === filters.targetType);
    }

    logs.sort((a, b) => {
      const ta = Date.parse(a?.timestamp ?? '') || 0;
      const tb = Date.parse(b?.timestamp ?? '') || 0;
      return tb - ta;
    });

    const limit = Number.isInteger(filters.limit) && filters.limit > 0 ? filters.limit : 200;
    return logs.slice(0, limit);
  }

  function upsertAuditLogs(entries) {
    const current = ensureLoaded();
    const existingIds = new Set(current.auditLogs.map((e) => e?.id).filter(Boolean));
    const saved = [];

    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') continue;
      const id =
        typeof raw.id === 'string' && raw.id.trim()
          ? raw.id.trim()
          : `audit-${crypto.randomUUID().slice(0, 12)}`;
      if (existingIds.has(id)) {
        continue;
      }

      const normalized = {
        id,
        timestamp:
          typeof raw.timestamp === 'string' && raw.timestamp.trim()
            ? raw.timestamp.trim()
            : new Date().toISOString(),
        actorName:
          typeof raw.actorName === 'string' && raw.actorName.trim()
            ? raw.actorName.trim()
            : 'QC Inspector',
        actorRole:
          typeof raw.actorRole === 'string' && raw.actorRole.trim()
            ? raw.actorRole.trim()
            : 'qc_inspector',
        action:
          typeof raw.action === 'string' && raw.action.trim()
            ? raw.action.trim()
            : 'sync_completed',
        targetType:
          typeof raw.targetType === 'string' && raw.targetType.trim()
            ? raw.targetType.trim()
            : 'system',
        targetId:
          typeof raw.targetId === 'string' && raw.targetId.trim()
            ? raw.targetId.trim()
            : 'system',
        targetCode:
          typeof raw.targetCode === 'string' && raw.targetCode.trim()
            ? raw.targetCode.trim()
            : 'SYSTEM',
        summary:
          typeof raw.summary === 'string' && raw.summary.trim()
            ? raw.summary.trim()
            : 'Audit event recorded',
      };

      existingIds.add(id);
      current.auditLogs.unshift(normalized);
      saved.push(normalized);
    }

    if (current.auditLogs.length > MAX_AUDIT_LOGS) {
      current.auditLogs = current.auditLogs.slice(0, MAX_AUDIT_LOGS);
    }

    if (saved.length > 0) {
      persist();
    }

    return {
      saved,
      savedCount: saved.length,
      totalAuditLogs: current.auditLogs.length,
    };
  }

  function recordPredictionMetric() {
    const current = ensureLoaded();
    current.metrics.totalPredictions += 1;
    current.metrics.lastPredictAt = new Date().toISOString();
    persist();
    return current.metrics;
  }

  function recordDatasetExport(meta) {
    const current = ensureLoaded();
    const entry = {
      id: `exp-${crypto.randomUUID().slice(0, 10)}`,
      format: meta.format,
      filename: meta.filename,
      exportedImages: meta.exportedImages ?? 0,
      exportedBoxes: meta.exportedBoxes ?? 0,
      skippedRejected: meta.skippedRejected ?? 0,
      exportedAt: new Date().toISOString(),
    };
    current.datasetExports.unshift(entry);
    if (current.datasetExports.length > MAX_DATASET_EXPORTS) {
      current.datasetExports = current.datasetExports.slice(0, MAX_DATASET_EXPORTS);
    }
    current.metrics.totalDatasetExports += 1;
    persist();
    return entry;
  }

  function getMetrics() {
    const current = ensureLoaded();
    return { ...current.metrics };
  }

  function getSnapshot() {
    const current = ensureLoaded();
    return {
      schemaVersion: current.schemaVersion,
      createdAt: current.createdAt,
      updatedAt: current.updatedAt,
      metrics: { ...current.metrics },
      stats: getStats(),
    };
  }

  function reset() {
    state = createInitialDbState();
    atomicWriteJsonSync(resolvedPath, state);
    return state;
  }

  // Eagerly bootstrap database file on instantiation so `backend/data/inspectai_db.json` always exists
  ensureLoaded();

  return {
    dbPath: resolvedPath,
    getStats,
    getMetrics,
    getSnapshot,
    listInspections,
    getInspectionById,
    upsertInspections,
    attachCapaToInspection,
    listAuditLogs,
    upsertAuditLogs,
    recordPredictionMetric,
    recordDatasetExport,
    reset,
  };
}

export const defaultDb = createDatabase();
