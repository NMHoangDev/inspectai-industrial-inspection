# InspectAI v2.0 — AI Vision, Sync, SSE & Active Learning Backend

This directory provides **two 100% OpenAPI-compatible backend runtimes** sharing the exact same `/api/v1/*` JSON & SSE contracts and crash-safe JSON-WAL database schema:

1. **Zero-Dependency Node.js 22 Production Server (`backend/server.mjs`)** — Starts in `<200 ms` with zero extra `npm install` packages. Ideal for instant local execution, Expo Web/Mobile sync, CI E2E testing, and air-gapped edge gateways.
2. **Python FastAPI + Ultralytics YOLOv11 GPU Microservice (`backend/fastapi_yolo/`)** — Production Docker container for NVIDIA CUDA / ONNX / OpenCV inference scaling.

---

## 1. Quickstart — Zero-Dependency Node.js 22 Server

Requires Node.js `>=20.11` (verified on `v22.11.0`).

```bash
# From project root (industrial-inspection-app/)
npm run backend
# OR directly:
node backend/server.mjs
```

Environment variables (optional):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8000` | HTTP + SSE listening port |
| `HOST` | `127.0.0.1` | Bind address (use `0.0.0.0` for LAN / Expo Go physical devices) |
| `INSPECTAI_DB_PATH` | `backend/data/inspectai_db.json` | Crash-safe atomic JSON-WAL datastore file |

Verify health immediately:

```bash
curl http://127.0.0.1:8000/api/v1/health
```

---

## 2. Quickstart — FastAPI + Ultralytics YOLOv11 GPU Microservice (Docker)

### Local Python Virtualenv
```bash
cd backend/fastapi_yolo
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt

# Optional: mount custom trained YOLOv11 weights from Active Learning export
export YOLO_WEIGHTS_PATH=/path/to/inspectai_yolo11s.pt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### Docker Production Deployment
```bash
cd backend/fastapi_yolo
docker build -t inspectai-yolo-backend:2.0 .

# CPU mode
docker run -d --name inspectai-backend \
  -p 8000:8000 \
  -v inspectai_data:/app/data \
  inspectai-yolo-backend:2.0

# NVIDIA GPU mode with custom YOLOv11 weights
docker run -d --name inspectai-backend-gpu \
  --gpus all \
  -p 8000:8000 \
  -e YOLO_WEIGHTS_PATH=/app/weights/inspectai_yolo11s.pt \
  -v $(pwd)/weights:/app/weights:ro \
  -v inspectai_data:/app/data \
  inspectai-yolo-backend:2.0
```

---

## 3. REST & SSE API Contract (`/api/v1/*`)

| Method & Route | Description |
| --- | --- |
| `GET /api/v1/health` *(alias: `GET /health`)* | Service liveness, active model version, uptime, and JSON-WAL DB counts (`inspections`, `confirmedDefects`, `auditLogs`). |
| `POST /api/v1/predict` | Runs CV inference (`image_uri`, `specimen_id?`, `confidence_threshold`, `iou_threshold`, `asset_type`) with PNG/JPEG/WebP/GIF/SVG header parsing, byte-stream entropy localization, calibrated specimen recognition, and real **IoU Non-Maximum Suppression (NMS)**. |
| `GET /api/v1/inspections` | Lists persisted inspections (optional query filters: `plantId`, `status`, `assetId`, `limit`). |
| `GET /api/v1/inspections/:id` | Retrieves a single stored inspection record by ID. |
| `POST /api/v1/inspections/sync` | Idempotent batch upsert of `{ inspections: [...], auditLogs?: [...] }` by `id`, tracks NCR status transitions, persists atomically, and broadcasts SSE `sync_completed`. |
| `GET /api/v1/audit-logs` | Lists persistent RBAC / HITL / NCR audit trail entries (`limit`, `action`, `targetType`). |
| `POST /api/v1/audit-logs` | Persists single or batch audit log entries and broadcasts SSE `audit_log`. |
| `POST /api/v1/capa/generate` | Generates domain-specific **5-Why Root Cause Analysis + Immediate Containment + 8D Corrective/Preventive Actions** tailored to the inspection's defect categories. |
| `GET /api/v1/datasets/export?format=yolo\|coco` | Exports HITL-verified ground-truth defects (`reviewState === 'confirmed'`, strictly excluding `rejected` false positives) as a **YOLOv8/v11** (`classes.txt`, `data.yaml`, `labels/*.txt`) or **COCO 1.0 JSON** bundle. |
| `POST /api/v1/datasets/export` | Same as `GET`, also accepting `{ format, inspections }` directly for offline-first clients. |
| `GET /api/v1/events` | Real **Server-Sent Events (`text/event-stream`)** stream emitting `connected`, periodic `heartbeat`, `sync_completed`, `audit_log`, `capa_generated`, `dataset_exported`, and `prediction_completed`. |

---

## 4. Crash-Safe Persistence & Active Learning Loop

- **Atomic JSON-WAL (`backend/database.mjs`)**: Every mutation writes to a unique `.wal.tmp` file, calls `fs.fsyncSync(fd)` to flush OS page caches, and executes an atomic `fs.renameSync` replacement so sudden power loss never leaves half-written JSON.
- **Active Learning Retraining Loop**:
  1. Inspectors confirm true defects and reject false positives in InspectAI Studio (HITL).
  2. Export verified labels via `GET /api/v1/datasets/export?format=yolo` (rejected boxes are strictly excluded).
  3. Train fine-tuned weights with Ultralytics:
     ```bash
     yolo detect train data=data.yaml model=yolo11s.pt epochs=50 imgsz=640
     ```
  4. Mount `runs/detect/train/weights/best.pt` into `YOLO_WEIGHTS_PATH` for continuous accuracy gains.
