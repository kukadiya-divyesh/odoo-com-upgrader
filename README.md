# OCU Local — Odoo Community Upgrader (v10 → v20)

Full-stack local replica of the **Odoo Community Upgrade** web platform and sequential version-hop orchestration engine, built with **FastAPI + React (Vite)** and a pluggable `migration_engine` targeting **Odoo 10.0 → 20.0** (with `19.0 → 20.0` wired end-to-end first).

---

## Architecture

```text
odoo-community-upgrader/
├── backend/                  # FastAPI + SQLAlchemy + WebSocket + 5 MiB chunked uploads
│   └── app/
│       ├── routers/          # /api/auth, /api/upload/*, /api/migrations/*, /api/matrix/*
│       └── services/         # backup_inspector.py, version_matrix.py, pipeline.py, ws_manager.py
├── migration_engine/         # Per-version hop scripts, AST diff generator, Docker runner template
│   ├── ast_diff_generator.py # Compares two local Odoo source trees using Python AST
│   ├── run_hop.py            # CLI runner executed per hop (pre-startup SQL -> Odoo/OpenUpgrade)
│   ├── Dockerfile.template   # Parameterized Python/PostgreSQL runner image per Odoo version
│   ├── common/               # db_utils.py (suspend/restore constraints, disable UI, neutralize), sanity_checks.py
│   └── hops/
│       ├── v19_to_v20/       # Complete primary hop: manifest.json, pre_startup.sql, pre/post/end scripts
│       └── v10_to_v11..v18_to_v19/  # Hop manifests for the full 10 -> 20 sequential chain
├── frontend/                 # React + Vite + TypeScript dashboard
│   └── src/components/       # UploadDropzone, PostUploadConfig, Dashboard, MigrationDetail, VersionMatrix
└── docker-compose.yml
```

## Quick Start (Local)

### 1. Backend
```bash
cd /Users/macos/workspace/odoo-community-upgrader/backend
/usr/local/bin/python3.10 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend
```bash
cd /Users/macos/workspace/odoo-community-upgrader/frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## API Flow (Matching OCU)
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/ws-token`
- **Chunked Upload (5 MiB):** `POST /api/upload/init` → `POST /api/upload/chunk/{id}?chunk_index=N` → `POST /api/upload/complete/{id}`
- **Migrations:** `POST /api/migrations`, `GET /api/migrations`, `GET /api/migrations/{id}`, `GET /api/migrations/{id}/logs`, `GET /api/migrations/{id}/logs/download`, `GET /api/migrations/{id}/download`, `POST /api/migrations/{id}/cancel`, `DELETE /api/migrations/{id}`
- **Real-Time Progress:** WebSocket `/ws/migrations/{id}?token=<ws_token>` + polling fallback
- **10 → 20 Matrix:** `GET /api/matrix`, `GET /api/matrix/hops/{src}/{dst}`

## Running AST Diff Between Two Local Odoo Versions
```bash
python3 migration_engine/ast_diff_generator.py \
  --source /Users/macos/workspace/odoo18/addons \
  --target /Users/macos/workspace/odoo19/addons \
  --out diff_18_19.py
```

## Running a Hop CLI Check (Dry Run)
```bash
python3 migration_engine/run_hop.py --src 19 --dst 20 --db test_db --dry-run
```
