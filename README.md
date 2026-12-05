<div align="center">
  <img src="frontend/public/icons/icon-192.png" alt="WasteVisor Logo" width="84" height="84" />
  <h1>WasteVisor</h1>
  <p><strong>Know Before You Throw.</strong><br />Guest-first AI household waste advisor for deterministic reuse, repair, resale, compost, and safe disposal guidance.</p>

  <p>
    <a href="https://wastevisor.vercel.app"><strong>Live App</strong></a> ·
    <a href="https://wastevisor-backend.agreeableforest-ad4ce4f2.centralindia.azurecontainerapps.io/api/health"><strong>API Health</strong></a> ·
    <a href="https://github.com/tusharsingh-sde/WasteVisor/releases/tag/v1.0.0"><strong>v1.0.0 Release</strong></a>
  </p>

  <p>
    <img src="https://github.com/tusharsingh-sde/WasteVisor/actions/workflows/backend-ci.yml/badge.svg" alt="Backend CI" />
    <img src="https://img.shields.io/badge/tests-109%20passed-22c55e" alt="Tests" />
    <img src="https://img.shields.io/badge/frontend-Next.js%20%7C%20Tailwind%20v4-09090b" alt="Frontend" />
    <img src="https://img.shields.io/badge/backend-FastAPI%20%7C%20Python%203.12-09090b" alt="Backend" />
    <img src="https://img.shields.io/badge/deploy-Vercel%20%2B%20Azure%20ACA-09090b" alt="Deployment" />
  </p>
</div>

---

## Overview

Most recycling apps force sign-up upfront or delegate critical disposal rules entirely to an LLM. **WasteVisor** flips both defaults:

- **Zero-friction entry:** Scan an item from your camera/gallery, select manually, or run built-in demo samples immediately as a guest.
- **Deterministic decisions, AI-assisted UX:** Vision identifies the item and its condition; a structured YAML rule and impact engine ranks actions; an LLM generates tailored step-by-step execution kits.
- **Multi-device sync on demand:** Optional sign-in via Email, Google, or GitHub merges prior guest activity into your account without data loss.

---

## Application Walkthrough

<div align="center">
  <table>
    <tr>
      <td align="center" valign="top" width="50%">
        <img src="docs/screenshots/wastevisor-1.webp" alt="Guest-First Scan and Sample Entry" width="260" />
        <p><strong>1. Guest-First Scan &amp; Sample Entry</strong></p>
        <p>Instant item scanning via camera, gallery, or manual entry with zero sign-up friction. Built-in demo samples let users test the full workflow immediately before creating an account.</p>
      </td>
      <td align="center" valign="top" width="50%">
        <img src="docs/screenshots/wastevisor-2.webp" alt="Vision Detection and Safety Verification" width="260" />
        <p><strong>2. Vision Detection &amp; Safety Verification</strong></p>
        <p>Displays AI item identification with match confidence, detected material, and editable condition controls. Detected risks (such as spoiled food) are automatically surfaced and locked under visible hazards for safety.</p>
      </td>
    </tr>
    <tr>
      <td align="center" valign="top" width="50%">
        <img src="docs/screenshots/wastevisor-3.webp" alt="Ranked Action Plan and Execution Guide" width="260" />
        <p><strong>3. Ranked Action Plan &amp; Execution Guide</strong></p>
        <p>Presents the top deterministic recommendation with safety notices, estimated waste diversion and CO₂e savings, an interactive preparation checklist, and a tailored step-by-step guide.</p>
      </td>
      <td align="center" valign="top" width="50%">
        <img src="docs/screenshots/wastevisor-4.webp" alt="Impact Dashboard and Account Sync" width="260" />
        <p><strong>4. Impact Dashboard &amp; Account Sync</strong></p>
        <p>Tracks cumulative CO₂e saved, waste diverted, value recovered, and completed action history locally for guests, with one-tap sign-in to merge and sync logs across devices.</p>
      </td>
    </tr>
  </table>
</div>

---

## System Architecture

```mermaid
flowchart LR
    U[User / Installable PWA] --> FE[Next.js App Router<br/>Vercel]
    FE -->|Auth Proxy /api/auth/*| NA[Neon Better Auth<br/>Email · Google · GitHub]
    FE -->|REST + Bearer JWT / Session ID| BE[FastAPI Backend<br/>Azure Container Apps · centralindia]

    BE -->|JWKS EdDSA Verification| NA
    BE -->|Image Identification| GM[Gemini Vision API]
    BE -->|Action Guide Generation| GQ[Groq API]
    BE -->|Deterministic Ranking & Impact| KB[(YAML Knowledge Base<br/>& Impact Factors)]
    BE -->|History & Claimed Sessions| PG[(Neon PostgreSQL)]
```

---

## Key Engineering Decisions

- **Bounded AI over raw LLM prompting:** Item ranking and environmental impact scoring run deterministically against versioned YAML datasets (`knowledge_base.yaml`, `impact_factors.yaml`), backed by a dedicated evaluation suite (`backend/evals/`) to measure accuracy regressions independently of UI changes.
- **Guest-first identity with atomic session claiming:** Every browser starts with an anonymous session ID so scanning and `/impact` tracking work immediately. Signing in triggers `POST /api/auth/claim-session`, atomically migrating historical guest records to the authenticated user.
- **Stateless EdDSA/JWKS verification:** The FastAPI backend validates Neon Better Auth JWTs directly against the remote JWKS endpoint using `PyJWT[crypto]`, avoiding shared session tables or tight backend-to-frontend auth coupling.
- **Scale-to-zero cloud footprint:** The backend ships as a slim non-root Docker image (`python:3.12-slim`) via GHCR to Azure Container Apps (`min-replicas: 0`, `max-replicas: 2`) paired with pooled Neon Postgres for near-zero idle cost.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend & PWA** | Next.js (App Router), TypeScript, Tailwind CSS v4, Service Worker (`sw.js`) |
| **Backend API** | FastAPI, Python 3.12, Pydantic, Uvicorn |
| **AI & Evals** | Gemini API (vision identification), Groq API (action guides), custom `evals/` harness |
| **Database & Auth** | Neon PostgreSQL, Neon Better Auth (Email, Google, GitHub OAuth), EdDSA/JWKS JWT |
| **Infrastructure & CI** | Docker, GitHub Container Registry (GHCR), Azure Container Apps (`centralindia`), Vercel, GitHub Actions |

---

## Repository Structure

```text
WasteVisor/
├── .github/workflows/
│   └── backend-ci.yml         # Automated lint, typecheck, and test pipeline
├── backend/
│   ├── app/
│   │   ├── api/               # Route handlers (identify, recommend, guide, tracking, auth, demo, health)
│   │   ├── core/              # Settings & JWKS JWT verification
│   │   ├── data/              # Deterministic knowledge_base.yaml & impact_factors.yaml
│   │   ├── schemas/           # Strict Pydantic request/response models
│   │   └── services/          # Vision, ranking, guide generation, and storage services
│   ├── evals/                 # Evaluation dataset, metrics, and CLI runner
│   ├── samples/               # Built-in demo item images and fixtures
│   ├── tests/                 # 109 pytest unit & integration tests
│   ├── Dockerfile             # Non-root python:3.12-slim production image
│   └── pyproject.toml         # pytest, ruff, and mypy configuration
└── frontend/
    ├── app/                   # Next.js routes (/, /impact, /auth/[path], /api/auth/[...path])
    ├── components/            # ScanFlow, ConfirmStep, PlanStep, ImpactView, AuthProvider, PWA hooks
    ├── lib/                   # Typed API client, auth client/server helpers, session & image utils
    └── public/                # PWA icons, manifest.webmanifest, and service worker
```

---

## Local Development

### Prerequisites
- Python 3.12+
- Node.js 20+
- Neon PostgreSQL + Neon Auth project, Gemini API key, and Groq API key

### 1. Backend

```bash
cd backend
python -m venv .venv

# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Fill in DATABASE_URL, GEMINI_API_KEY, GROQ_API_KEY, and NEON_AUTH_BASE_URL

uvicorn app.main:app --reload --port 8000
```

Verify the server is healthy at `http://localhost:8000/api/health`.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
# Fill in NEXT_PUBLIC_API_URL=http://localhost:8000, NEON_AUTH_BASE_URL, and NEON_AUTH_COOKIE_SECRET

npm run dev
```

Open `http://localhost:3000`.

---

## Testing & Verification

```bash
# Backend test suite (109 tests)
cd backend
pytest

# Run knowledge/ranking evaluation harness
python -m evals.run_eval

# Frontend production build check
cd ../frontend
npm run build
```

---

## Production Deployment

- **Frontend:** Deployed on **Vercel** from `main` (root directory: `frontend`).
- **Backend:** Built with `docker build --provenance=false --sbom=false`, published to `ghcr.io/tusharsingh-sde/wastevisor-backend:v1`, and deployed to **Azure Container Apps** (`centralindia`).
- **Environment Sync:** Production CORS origins (`CORS_ORIGINS`), Neon Better Auth trusted domains, and OAuth callback/homepage URLs are pinned to `https://wastevisor.vercel.app`.
