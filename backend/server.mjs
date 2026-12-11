/**
 * InspectAI v2.0 — Real Runnable Full-Stack AI Vision, Sync, SSE & Active Learning Backend
 *
 * Pure Node.js 22+ ESM production server (ZERO external npm dependencies).
 * Starts in <200ms via `node backend/server.mjs` or `npm run backend`.
 *
 * Endpoints:
 *   GET  /api/v1/health  (+ /health alias)
 *   POST /api/v1/predict
 *   GET  /api/v1/inspections  (+ /api/v1/inspections/:id)
 *   POST /api/v1/inspections/sync
 *   GET  /api/v1/audit-logs
 *   POST /api/v1/audit-logs
 *   POST /api/v1/capa/generate
 *   GET  /api/v1/datasets/export?format=yolo|coco
 *   POST /api/v1/datasets/export
 *   GET  /api/v1/events  (Server-Sent Events realtime bus + heartbeat)
 */

import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  MODEL_VERSION,
  analyzeImagePayload,
  generateCapa5Why,
} from './cvAnalyzer.mjs';
import { createDatabase, defaultDb } from './database.mjs';
import { exportActiveLearningDataset } from './datasetExporter.mjs';

const SERVICE_NAME = 'InspectAI Vision & Sync Backend';
const SERVICE_VERSION = '2.0.0';
const MAX_JSON_BODY_BYTES = 15 * 1024 * 1024; // 15 MB
const SSE_HEARTBEAT_INTERVAL_MS = 15_000;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, Accept, X-Requested-With, Cache-Control',
  'Access-Control-Max-Age': '86400',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...CORS_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
    'X-InspectAI-Version': SERVICE_VERSION,
    ...extraHeaders,
  });
  res.end(body);
}

/**
 * Safely reads & parses JSON body with strict byte cap (15MB).
 * Never crashes the server on malformed JSON or oversized payloads.
 */
function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let oversized = false;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        oversized = true;
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (oversized) {
        const err = new Error(
          `Payload exceeds ${Math.round(maxBytes / (1024 * 1024))}MB limit`
        );
        err.statusCode = 413;
        reject(err);
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        resolve(parsed);
      } catch {
        const err = new Error('Malformed JSON request body');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => {
      const wrapped = new Error(`Request stream error: ${err.message}`);
      wrapped.statusCode = 400;
      reject(wrapped);
    });
  });
}

function parseOptionalInt(value) {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseBool(value) {
  if (typeof value === 'boolean') return value;
  const lower = String(value ?? '').trim().toLowerCase();
  return lower === 'true' || lower === '1' || lower === 'yes';
}

/**
 * Creates a self-contained InspectAI HTTP + SSE server instance.
 */
export function createInspectAiServer(options = {}) {
  const db = options.dbPath
    ? createDatabase(options.dbPath)
    : options.db || defaultDb;
  const startedAtMs = Date.now();
  const sseClients = new Set();

  function formatSseFrame(eventName, data, id) {
    const lines = [];
    if (id) lines.push(`id: ${id}`);
    lines.push(`event: ${eventName}`);
    lines.push(`data: ${JSON.stringify(data)}`);
    return `${lines.join('\n')}\n\n`;
  }

  function broadcastSse(eventName, payload) {
    if (sseClients.size === 0) return;
    const frame = formatSseFrame(
      eventName,
      {
        ...payload,
        event: eventName,
        timestamp: new Date().toISOString(),
      },
      crypto.randomUUID().slice(0, 12)
    );

    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const heartbeatTimer = setInterval(() => {
    if (sseClients.size === 0) return;
    broadcastSse('heartbeat', {
      uptimeSec: Math.round(((Date.now() - startedAtMs) / 1000) * 10) / 10,
      sseClients: sseClients.size,
    });
  }, options.heartbeatMs || SSE_HEARTBEAT_INTERVAL_MS);
  if (typeof heartbeatTimer.unref === 'function') {
    heartbeatTimer.unref();
  }

  function buildHealthPayload() {
    const stats = db.getStats();
    return {
      ok: true,
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      model: MODEL_VERSION,
      uptimeSec: Math.round(((Date.now() - startedAtMs) / 1000) * 10) / 10,
      dbStats: {
        inspections: stats.inspections,
        confirmedDefects: stats.confirmedDefects,
        auditLogs: stats.auditLogs,
      },
      metrics: db.getMetrics(),
      sseClients: sseClients.size,
      timestamp: new Date().toISOString(),
    };
  }

  const server = http.createServer(async (req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    const rawUrl = req.url || '/';

    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl, `http://${req.headers.host || '127.0.0.1'}`);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid request URL' });
      return;
    }

    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

    // Universal CORS Preflight
    if (method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS);
      res.end();
      return;
    }

    try {
      // 1. GET /api/v1/health (+ /health alias & root metadata)
      if (
        method === 'GET' &&
        (pathname === '/api/v1/health' || pathname === '/health' || pathname === '/')
      ) {
        sendJson(res, 200, buildHealthPayload());
        return;
      }

      // 2. POST /api/v1/predict — Real Server CV Inference + IoU NMS
      if (method === 'POST' && pathname === '/api/v1/predict') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, {
            ok: false,
            error: 'Request body must be a JSON object',
          });
          return;
        }

        const result = analyzeImagePayload({
          image_uri: body.image_uri ?? body.imageUri ?? '',
          specimen_id: body.specimen_id ?? body.specimenId ?? '',
          confidence_threshold:
            body.confidence_threshold ?? body.confidenceThreshold ?? 0.55,
          iou_threshold: body.iou_threshold ?? body.iouThreshold ?? 0.45,
          asset_type: body.asset_type ?? body.assetType ?? 'Industrial Component',
        });

        db.recordPredictionMetric();
        broadcastSse('prediction_completed', {
          modelVersion: result.modelVersion,
          detectionCount: result.detections.length,
          recommendedStatus: result.recommendedStatus,
          inferenceMs: result.inferenceMs,
        });

        sendJson(res, 200, result);
        return;
      }

      // 3. GET /api/v1/inspections & GET /api/v1/inspections/:id
      if (method === 'GET' && pathname === '/api/v1/inspections') {
        const inspections = db.listInspections({
          plantId: parsedUrl.searchParams.get('plantId') || undefined,
          status: parsedUrl.searchParams.get('status') || undefined,
          assetId: parsedUrl.searchParams.get('assetId') || undefined,
          limit: parseOptionalInt(parsedUrl.searchParams.get('limit')),
        });
        sendJson(res, 200, {
          ok: true,
          count: inspections.length,
          inspections,
          serverTimestamp: new Date().toISOString(),
        });
        return;
      }

      if (method === 'GET' && pathname.startsWith('/api/v1/inspections/')) {
        const inspectionId = decodeURIComponent(
          pathname.slice('/api/v1/inspections/'.length)
        );
        const found = db.getInspectionById(inspectionId);
        if (!found) {
          sendJson(res, 404, {
            ok: false,
            error: `Inspection "${inspectionId}" not found`,
          });
          return;
        }
        sendJson(res, 200, { ok: true, inspection: found });
        return;
      }

      // 4. POST /api/v1/inspections/sync — Idempotent Upsert + SSE Broadcast
      if (method === 'POST' && pathname === '/api/v1/inspections/sync') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, {
            ok: false,
            error: 'Request body must be a JSON object',
          });
          return;
        }

        const rawInspections = Array.isArray(body.inspections)
          ? body.inspections
          : Array.isArray(body.records)
          ? body.records
          : body.inspection && typeof body.inspection === 'object'
          ? [body.inspection]
          : [];

        const rawAuditLogs = Array.isArray(body.auditLogs) ? body.auditLogs : [];

        const syncResult = db.upsertInspections(rawInspections, {
          actorName: body.actorName || body.inspectorName,
        });

        let auditLogsSynced = 0;
        if (rawAuditLogs.length > 0) {
          const auditResult = db.upsertAuditLogs(rawAuditLogs);
          auditLogsSynced = auditResult.savedCount;
        }

        const stats = db.getStats();
        broadcastSse('sync_completed', {
          syncedIds: syncResult.syncedIds,
          insertedCount: syncResult.insertedCount,
          updatedCount: syncResult.updatedCount,
          auditLogsSynced,
          totalStored: syncResult.totalStored,
        });

        sendJson(res, 200, {
          ok: true,
          syncedIds: syncResult.syncedIds,
          insertedCount: syncResult.insertedCount,
          updatedCount: syncResult.updatedCount,
          auditLogsSynced,
          totalStored: syncResult.totalStored,
          dbStats: {
            inspections: stats.inspections,
            confirmedDefects: stats.confirmedDefects,
            auditLogs: stats.auditLogs,
          },
          serverTimestamp: syncResult.serverTimestamp,
        });
        return;
      }

      // 5. GET & POST /api/v1/audit-logs — Persistent Audit Trail
      if (method === 'GET' && pathname === '/api/v1/audit-logs') {
        const auditLogs = db.listAuditLogs({
          action: parsedUrl.searchParams.get('action') || undefined,
          targetType: parsedUrl.searchParams.get('targetType') || undefined,
          limit: parseOptionalInt(parsedUrl.searchParams.get('limit')),
        });
        sendJson(res, 200, {
          ok: true,
          count: auditLogs.length,
          auditLogs,
          serverTimestamp: new Date().toISOString(),
        });
        return;
      }

      if (method === 'POST' && pathname === '/api/v1/audit-logs') {
        const body = await readJsonBody(req);
        let entries = [];
        if (Array.isArray(body)) {
          entries = body;
        } else if (body && typeof body === 'object') {
          if (Array.isArray(body.auditLogs)) {
            entries = body.auditLogs;
          } else if (body.entry && typeof body.entry === 'object') {
            entries = [body.entry];
          } else if (body.action || body.summary) {
            entries = [body];
          }
        }

        if (entries.length === 0) {
          sendJson(res, 400, {
            ok: false,
            error: 'Provide an audit log object or { auditLogs: [...] } array',
          });
          return;
        }

        const result = db.upsertAuditLogs(entries);
        if (result.saved.length > 0) {
          broadcastSse('audit_log', {
            savedCount: result.savedCount,
            latest: result.saved[0],
            totalAuditLogs: result.totalAuditLogs,
          });
        }

        sendJson(res, 200, {
          ok: true,
          savedCount: result.savedCount,
          auditLogs: result.saved,
          totalAuditLogs: result.totalAuditLogs,
          serverTimestamp: new Date().toISOString(),
        });
        return;
      }

      // 6. POST /api/v1/capa/generate — Domain-Specific 5-Why & 8D CAPA
      if (method === 'POST' && pathname === '/api/v1/capa/generate') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, {
            ok: false,
            error: 'Request body must be a JSON object',
          });
          return;
        }

        let record =
          body.record && typeof body.record === 'object' ? body.record : null;
        if (!record && typeof body.inspectionId === 'string') {
          record = db.getInspectionById(body.inspectionId);
        }
        if (!record && (body.id || body.code || Array.isArray(body.defects))) {
          record = body;
        }

        if (!record) {
          sendJson(res, 400, {
            ok: false,
            error: 'Missing inspection "record" payload or valid "inspectionId"',
          });
          return;
        }

        const capa = generateCapa5Why(record);
        const persistedToRecord = db.attachCapaToInspection(record.id, capa);

        broadcastSse('capa_generated', {
          inspectionId: record.id || null,
          inspectionCode: record.code || null,
          rootCauseCategory: capa.rootCauseCategory,
          targetDueDate: capa.targetDueDate,
        });

        sendJson(res, 200, {
          ok: true,
          capa,
          persistedToRecord,
          serverTimestamp: new Date().toISOString(),
        });
        return;
      }

      // 7. GET & POST /api/v1/datasets/export — Active Learning YOLO / COCO
      if (
        (method === 'GET' || method === 'POST') &&
        pathname === '/api/v1/datasets/export'
      ) {
        const body = method === 'POST' ? await readJsonBody(req) : {};
        const formatRaw =
          parsedUrl.searchParams.get('format') ||
          (body && typeof body === 'object' ? body.format : null) ||
          'yolo';
        const format = String(formatRaw).trim().toLowerCase();

        if (format !== 'yolo' && format !== 'coco') {
          sendJson(res, 400, {
            ok: false,
            error: `Invalid export format "${format}". Supported formats: "yolo", "coco".`,
          });
          return;
        }

        const includePending = parseBool(
          parsedUrl.searchParams.get('includePending') ??
            parsedUrl.searchParams.get('include_pending') ??
            body?.includePending ??
            body?.include_pending ??
            false
        );

        const sourceInspections =
          Array.isArray(body?.inspections) && body.inspections.length > 0
            ? body.inspections
            : db.listInspections();

        const exported = exportActiveLearningDataset({
          inspections: sourceInspections,
          format,
          includePending,
        });

        db.recordDatasetExport({
          format: exported.format,
          filename: exported.filename,
          exportedImages: exported.stats.exportedImages,
          exportedBoxes: exported.stats.exportedBoxes,
          skippedRejected: exported.stats.skippedRejected,
        });

        broadcastSse('dataset_exported', {
          format: exported.format,
          filename: exported.filename,
          exportedImages: exported.stats.exportedImages,
          exportedBoxes: exported.stats.exportedBoxes,
          skippedRejected: exported.stats.skippedRejected,
        });

        sendJson(res, 200, {
          ok: true,
          format: exported.format,
          stats: exported.stats,
          filename: exported.filename,
          mimeType: exported.mimeType,
          content: exported.content,
          bundle: exported.bundle,
          serverTimestamp: new Date().toISOString(),
        });
        return;
      }

      // 8. GET /api/v1/events — Real Server-Sent Events (SSE) Stream
      if (method === 'GET' && pathname === '/api/v1/events') {
        res.writeHead(200, {
          ...CORS_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        if (typeof res.flushHeaders === 'function') {
          res.flushHeaders();
        }

        sseClients.add(res);
        res.write('retry: 3000\n');
        res.write(
          formatSseFrame(
            'connected',
            {
              service: SERVICE_NAME,
              version: SERVICE_VERSION,
              sseClients: sseClients.size,
              timestamp: new Date().toISOString(),
            },
            crypto.randomUUID().slice(0, 12)
          )
        );

        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      // 404 JSON fallback
      sendJson(res, 404, {
        ok: false,
        error: `Route not found: ${method} ${pathname}`,
      });
    } catch (err) {
      const statusCode =
        err && typeof err === 'object' && Number.isInteger(err.statusCode)
          ? err.statusCode
          : 500;
      const message =
        err instanceof Error ? err.message : 'Internal server error';
      sendJson(res, statusCode, { ok: false, error: message });
    }
  });

  function closeAll() {
    clearInterval(heartbeatTimer);
    for (const client of sseClients) {
      try {
        client.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    return new Promise((resolve) => {
      server.close(() => resolve());
    });
  }

  return {
    server,
    db,
    broadcastSse,
    closeAll,
  };
}

// Direct CLI execution entrypoint (`node backend/server.mjs`)
const isDirectExecution =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const port = Number.parseInt(process.env.PORT || '8000', 10) || 8000;
  const host = process.env.HOST || '127.0.0.1';
  const instance = createInspectAiServer();

  instance.server.listen(port, host, () => {
    const dbStats = instance.db.getStats();
    console.log(
      `[InspectAI Backend v${SERVICE_VERSION}] Listening on http://${host}:${port}`
    );
    console.log(
      `[InspectAI Backend] Model=${MODEL_VERSION} | DB=${instance.db.dbPath} (inspections=${dbStats.inspections}, confirmedDefects=${dbStats.confirmedDefects}, auditLogs=${dbStats.auditLogs})`
    );
  });

  const shutdown = async (signal) => {
    console.log(
      `[InspectAI Backend] Received ${signal}, shutting down cleanly...`
    );
    await instance.closeAll();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export const __dirname = path.dirname(fileURLToPath(import.meta.url));
