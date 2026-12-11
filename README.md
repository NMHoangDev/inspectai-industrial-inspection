# InspectAI — Cross-Platform AI-Powered Industrial Inspection System

> **Enterprise-grade Cross-Platform Visual QA & NDT Inspection Platform** built with **React Native (Expo SDK 52 + Expo Router + React Native Web + NativeWind v4)**, a light-first **shadcn/ui Zinc** design system, a **Live Node 22 AI/Sync/SSE Backend**, a **Python FastAPI + YOLOv11 GPU Microservice**, and a **4-Layer Zero-Bug Verification Fortress**.

---

## Key Capabilities

- **True Cross-Platform Parity (iOS · Android · Desktop/Tablet Web)** — Single TypeScript codebase with an adaptive **shadcn/ui** shell (`248px` Left Sidebar on Desktop/Tablet Web, crisp Bottom Tab Bar on Mobile `< 768px`, Light/Dark Zinc themes, and 1-click **English / Tiếng Việt** bilingual UI).
- **AI Visual Inspection Workbench Pro** — 4 calibrated industrial specimens (*HP Turbine Blade*, *SMT PCB*, *ASME Weld Seam*, *CNC 6061 Housing*), custom photo upload with auto-compression, **Live Camera / Webcam capture**, optical zoom (`1x–3x`), **direct drag-to-draw Bounding Boxes**, **AI Anomaly Thermal Heatmap + Before/After Split Curtain (`RAW | AI`)**, calibrated physical metrology (`mm` / `in`), real-time Confidence Slider (`50%–95%`), and **Digital Signature Pad**.
- **ISO 2859-1 Batch Lot AQL Sampling** — Multi-sample lot inspection queue with automated `ACCEPT LOT` / `REJECT LOT` verdict computation (`AQL 0.65 / 1.0 / 2.5`) and 1-click NCR creation for failed units.
- **Human-in-the-Loop (HITL) & Active Learning Loop** — Confirm/Reject AI detections, log manual defects, run SOP Checklists (*ISO 9001*, *IPC-A-610*, *AWS D1.1*, *CNC Tolerance*), and export confirmed annotations directly as **YOLOv8/v11 (`.txt` + `data.yaml`)** or **COCO 1.0 (`.json`)** training datasets (strictly excluding rejected false positives).
- **AI Copilot 5-Why / 8D CAPA & ISO Certificates** — Automated 5-Why root cause & containment/corrective/preventive action generation, printable **ISO HTML / JSON Certificates** with embedded Inspector Signature and offline Verification QR Code.
- **Enterprise Governance & Offline-First Resilience** — Global **`Ctrl+K` / `⌘K` Command Palette**, 3-role **RBAC** (`QC Inspector`, `QA Lead`, `Plant Manager`), immutable **Audit Trail**, Equipment **QR Asset Identification Tags & Scanner**, Zod runtime schema validation, global `ErrorBoundary`, and Offline Sync Queue.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Cross-Platform Client (React Native · Expo SDK 52 · shadcn/ui)"]
        SHELL["Adaptive Shell<br/>Sidebar / Bottom Tabs · Ctrl+K · EN/VI"]
        STUDIO["AI Studio Pro<br/>Zoom · Draw BBox · Heatmap · Camera · Batch AQL"]
        GOV["Compliance & Assets<br/>Reports · NCR · CAPA 5-Why · Audit Trail · QR Tags"]
        STORE[("InspectionContext + Zod + AsyncStorage<br/>ImageCompressor · Offline Sync Queue")]
    end

    subgraph Backend["Live AI & Sync Backend (backend/)"]
        NODE["Node 22 Server (:8000)<br/>IoU NMS · Atomic JSON-WAL · SSE · YOLO/COCO Export"]
        FASTAPI["FastAPI + Ultralytics YOLOv11<br/>GPU Microservice (backend/fastapi_yolo/)"]
    end

    SHELL --> STUDIO & GOV
    STUDIO & GOV <--> STORE
    STORE <-->|"REST + SSE Sync"| NODE
    STUDIO -.->|"Optional GPU Inference"| FASTAPI
```

For deep technical documentation (Sequence Diagrams, State Machines, ERD, and 4-Layer Zero-Bug Architecture), see [`ARCHITECTURE_PLAN.md`](./ARCHITECTURE_PLAN.md).

---

## Quickstart

### Prerequisites
- **Node.js `>= 20`** (verified on `v22.11.0`) & **npm**
- *(Optional)* **Expo Go** on iOS / Android for mobile device preview
- *(Optional)* **Python 3.10+** + Docker for GPU FastAPI/YOLOv11 deployment in `backend/fastapi_yolo/`

### 1. Install Dependencies
```bash
npm install --legacy-peer-deps
```

### 2. Start the Live AI & Sync Backend (Terminal 1)
```bash
npm run backend
```
Starts the zero-dependency Node 22 AI/Sync/SSE server at `http://127.0.0.1:8000` (health check: `GET /api/v1/health`).

### 3. Run the Cross-Platform App (Terminal 2)
- **Web (Desktop & Mobile Responsive)**:
  ```bash
  npm run web
  ```
- **iOS / Android (Expo Go)**:
  ```bash
  npm start
  ```
- **Production Web Bundle (`dist/`)**:
  ```bash
  npm run export:web
  ```

---

## 4-Layer Zero-Bug Verification Suite

Run all static, lint, unit/property-based, and full-stack integration checks locally:

```bash
npm run typecheck   # TypeScript strict (0 errors)
npm run lint        # ESLint 9 flat config (--max-warnings=0)
npm test            # Vitest Unit & Property-Based Invariants (21/21 PASS)
npm run test:e2e    # Live Backend REST/SSE (9/9) + Playwright Browser E2E (9/9)
```

---

## Project Structure

```text
├── app/                         # Expo Router screens (Dashboard, AI Studio, Reports, Assets, Settings, Details)
├── src/
│   ├── components/
│   │   ├── ui/                  # shadcn/ui RN primitives (Button, Card, CommandPalette, SignaturePad, QrCodeCard, ...)
│   │   ├── common/              # Global ErrorBoundary
│   │   ├── charts/              # Memoized pure react-native-svg industrial charts
│   │   ├── inspection/          # BoundingBoxCanvas Pro, DefectReviewPanel, LiveCameraModal
│   │   └── layout/              # Responsive AppShell
│   ├── services/                # AI Vision Engine, ImageCompressor, CAPA 5-Why, Active Learning & Certificate Exporters
│   ├── store/                   # InspectionContext (Zod-safe AsyncStorage, RBAC, Audit Trail, Live Sync)
│   ├── schemas/                 # Zod runtime schemas & bounding-box sanitizers
│   ├── i18n/                    # Bilingual English / Vietnamese dictionary & provider
│   ├── theme/                   # Light & Dark Zinc shadcn tokens + ThemeProvider
│   ├── data/                    # Calibrated 800x540 industrial SVG specimens & realistic seed dataset
│   └── types/                   # Strict TypeScript domain contracts
├── backend/                     # Live Node 22 AI/Sync/SSE/Dataset server + fastapi_yolo/ GPU microservice
├── tests/                       # Vitest Unit/PBT invariants & Playwright Full-Stack E2E suite
└── ARCHITECTURE_PLAN.md         # Full system blueprint & thesis architecture specification
```
