/**
 * InspectAI Image Compressor & Storage Quota Monitor (v2.0)
 *
 * - Keeps compact calibrated SVG specimen data URIs untouched (~8–15 KB)
 * - Compresses large uploaded raster photos on Web via HTML5 Canvas (`maxDim: 1280`, JPEG `0.78`)
 *   with adaptive progressive quality scaling to prevent localStorage `QuotaExceededError`
 * - Reports InspectAI storage footprint across AsyncStorage / Web localStorage safely
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StorageUsageStats } from '../types/inspection';

export type { StorageUsageStats };

export interface CompressImageOptions {
  /** Maximum width or height in pixels (default 1280) */
  maxDim?: number;
  /** Initial JPEG quality in (0..1] (default 0.78) */
  quality?: number;
  /** Hard byte ceiling for the output data URI (default 450_000 bytes) */
  maxBytes?: number;
}

export interface CompressImageResult {
  uri: string;
  originalBytes: number;
  compressedBytes: number;
  wasCompressed: boolean;
}

interface Canvas2DLike {
  fillStyle: string;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  drawImage: (img: unknown, dx: number, dy: number, dw: number, dh: number) => void;
}

interface HtmlCanvasLike {
  width: number;
  height: number;
  getContext: (type: '2d') => Canvas2DLike | null;
  toDataURL: (type?: string, quality?: number) => string;
}

interface HtmlImageLike {
  crossOrigin: string | null;
  naturalWidth: number;
  naturalHeight: number;
  width: number;
  height: number;
  onload: (() => void) | null;
  onerror: ((err: unknown) => void) | null;
  src: string;
}

interface WebStorageLike {
  length: number;
  key: (index: number) => string | null;
  getItem: (key: string) => string | null;
}

interface WebRuntimeLike {
  document?: {
    createElement: (tag: string) => unknown;
  };
  Image?: new () => HtmlImageLike;
  localStorage?: WebStorageLike;
  TextEncoder?: new () => { encode: (input: string) => Uint8Array };
}

const DEFAULT_STORAGE_BUDGET_BYTES = 5 * 1024 * 1024; // 5 MB web localStorage standard ceiling
const INSPECTAI_KEY_PREFIX = '@inspectai:';

function getWebRuntime(): WebRuntimeLike {
  return globalThis as unknown as WebRuntimeLike;
}

export function estimateUtf8Bytes(input: string): number {
  if (!input) return 0;
  const rt = getWebRuntime();
  if (rt.TextEncoder) {
    try {
      return new rt.TextEncoder().encode(input).length;
    } catch {
      // Fallback below
    }
  }
  return input.length;
}

function loadImageElement(uri: string): Promise<HtmlImageLike> {
  return new Promise((resolve, reject) => {
    const rt = getWebRuntime();
    if (!rt.Image) {
      reject(new Error('Image API unavailable'));
      return;
    }
    const img = new rt.Image();
    if (uri.startsWith('http://') || uri.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    const timeout = setTimeout(() => reject(new Error('Image decode timed out')), 7000);
    img.onload = () => {
      clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timeout);
      reject(new Error('Image decode failed'));
    };
    img.src = uri;
  });
}

function renderScaledJpeg(
  img: HtmlImageLike,
  maxDim: number,
  quality: number
): string | null {
  const rt = getWebRuntime();
  if (!rt.document) return null;

  const naturalW = img.naturalWidth || img.width || 800;
  const naturalH = img.naturalHeight || img.height || 600;
  const longest = Math.max(naturalW, naturalH);
  const scale = longest > maxDim ? maxDim / longest : 1;

  const targetW = Math.max(64, Math.round(naturalW * scale));
  const targetH = Math.max(64, Math.round(naturalH * scale));

  const canvas = rt.document.createElement('canvas') as HtmlCanvasLike;
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Fill neutral dark industrial backdrop before rasterizing transparent PNGs to JPEG
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', Math.max(0.35, Math.min(0.95, quality)));
}

/**
 * Compresses large uploaded raster photos safely to prevent localStorage QuotaExceededError.
 * Built-in calibrated SVG specimen URIs are preserved untouched.
 */
export async function compressImageUri(
  uri: string,
  opts?: CompressImageOptions
): Promise<CompressImageResult> {
  const safeUri = typeof uri === 'string' ? uri.trim() : '';
  const originalBytes = estimateUtf8Bytes(safeUri);

  if (!safeUri) {
    return { uri: '', originalBytes: 0, compressedBytes: 0, wasCompressed: false };
  }

  // Keep calibrated vector SVG specimen URIs untouched (already compact ~8–15 KB)
  if (safeUri.startsWith('data:image/svg+xml')) {
    return {
      uri: safeUri,
      originalBytes,
      compressedBytes: originalBytes,
      wasCompressed: false,
    };
  }

  // External HTTP(S) URLs and tiny native file:// paths do not bloat storage
  if (
    safeUri.startsWith('http://') ||
    safeUri.startsWith('https://') ||
    safeUri.startsWith('file://')
  ) {
    return {
      uri: safeUri,
      originalBytes,
      compressedBytes: originalBytes,
      wasCompressed: false,
    };
  }

  const maxDim = Math.max(256, opts?.maxDim ?? 1280);
  const initialQuality = Math.max(0.4, Math.min(0.95, opts?.quality ?? 0.78));
  const maxBytes = Math.max(80_000, opts?.maxBytes ?? 450_000);

  const rt = getWebRuntime();
  if (!rt.document || !rt.Image) {
    // Native mobile or headless Node/Vitest runtime
    return {
      uri: safeUri,
      originalBytes,
      compressedBytes: originalBytes,
      wasCompressed: false,
    };
  }

  // Skip re-encoding already-small JPEG data URIs that fit well within budget
  if (safeUri.startsWith('data:image/jpeg') && originalBytes <= Math.min(180_000, maxBytes)) {
    return {
      uri: safeUri,
      originalBytes,
      compressedBytes: originalBytes,
      wasCompressed: false,
    };
  }

  try {
    const img = await loadImageElement(safeUri);
    const passes: Array<{ dim: number; q: number }> = [
      { dim: maxDim, q: initialQuality },
      { dim: Math.min(maxDim, 960), q: Math.min(initialQuality, 0.65) },
      { dim: Math.min(maxDim, 720), q: 0.54 },
      { dim: 560, q: 0.45 },
    ];

    let bestUri = safeUri;
    let bestBytes = originalBytes;

    for (const pass of passes) {
      const candidate = renderScaledJpeg(img, pass.dim, pass.q);
      if (!candidate) break;
      const candidateBytes = estimateUtf8Bytes(candidate);
      if (candidateBytes < bestBytes || bestBytes > maxBytes) {
        bestUri = candidate;
        bestBytes = candidateBytes;
      }
      if (bestBytes <= maxBytes) {
        break;
      }
    }

    const wasCompressed = bestUri !== safeUri && bestBytes < originalBytes;
    return {
      uri: wasCompressed || originalBytes > maxBytes ? bestUri : safeUri,
      originalBytes,
      compressedBytes: wasCompressed || originalBytes > maxBytes ? bestBytes : originalBytes,
      wasCompressed: wasCompressed || (bestUri !== safeUri && originalBytes > maxBytes),
    };
  } catch {
    return {
      uri: safeUri,
      originalBytes,
      compressedBytes: originalBytes,
      wasCompressed: false,
    };
  }
}

/**
 * Measures InspectAI storage usage across AsyncStorage (with Web localStorage fallback).
 */
export async function getStorageUsageStats(
  budgetBytes = DEFAULT_STORAGE_BUDGET_BYTES
): Promise<StorageUsageStats> {
  const safeBudget = Math.max(1024, budgetBytes);
  let usedBytes = 0;
  let itemCount = 0;

  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const inspectKeys = allKeys.filter((k) => k.startsWith(INSPECTAI_KEY_PREFIX));

    if (inspectKeys.length > 0) {
      const entries = await AsyncStorage.multiGet(inspectKeys);
      for (const [key, value] of entries) {
        if (value !== null) {
          usedBytes += estimateUtf8Bytes(key) + estimateUtf8Bytes(value);
          itemCount += 1;
        }
      }
    }
  } catch {
    // Fallback to direct Web localStorage inspection below
  }

  if (itemCount === 0) {
    const rt = getWebRuntime();
    if (rt.localStorage) {
      try {
        for (let i = 0; i < rt.localStorage.length; i += 1) {
          const key = rt.localStorage.key(i);
          if (!key || !key.startsWith(INSPECTAI_KEY_PREFIX)) continue;
          const val = rt.localStorage.getItem(key);
          if (val !== null) {
            usedBytes += estimateUtf8Bytes(key) + estimateUtf8Bytes(val);
            itemCount += 1;
          }
        }
      } catch {
        // Ignore restricted storage environments (private browsing / SSR)
      }
    }
  }

  const percentUsed = Math.min(100, Math.round((usedBytes / safeBudget) * 1000) / 10);

  return {
    usedBytes,
    budgetBytes: safeBudget,
    percentUsed,
    itemCount,
  };
}
