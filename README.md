# CronOps Pro — Cronjob.org Multi-Account Manager + Executor

A Node.js service that manages **multiple cronjob.org accounts**, **GitHub tokens** and **Azure PATs** as tagged/projected/collected lists, with full **CRUD + batch import/export**, complete **cronjob management** (create / enable / disable / delete / next-run / detailed logs), and a dynamic **executor** that runs `.mjs`/`.js` handlers on HTTP requests plus an **RTDB-backed job queue**. It ships with a **Next.js dashboard** (the "Precision Infrastructure System" design) and a full **test suite + emulator**.

> Implements [`SPEC-PLAN-cronjob-manager.md`](./SPEC-PLAN-cronjob-manager.md) with the UI from `cronjob-manager-ui.zip`.

---

## Repository layout

```
backend/     # Node.js + TypeScript + Fastify API + executor + RTDB queue
frontend/    # Next.js 14 dashboard (App Router, Tailwind)
```

## Architecture

```
[External auth layer] → [Frontend (Next.js, tinyauth, no self-auth)]
                              |  (every call → /proxy/* → x-api-secret injected server-side)
                              v
                    [Backend API (Fastify)]
   Resource CRUD · Taxonomy · Cronjob mgmt · Executor · Queue consumer · Logs
                              |
                    [Firebase RTDB]  (accounts, tokens, pats, jobs, taxonomy, exec-queue, logs)
```

- **Frontend never talks to cronjob.org/providers directly.** Each UI action maps 1:1 to a `/api/...` backend endpoint. The API secret lives **server-side only** (Next proxy route) and is never exposed to the browser.
- **RTDB is the source of truth**, configured via ENV — service-account credentials JSON (preferred) **or** legacy auth secret. A `RTDB_MODE=memory` escape hatch runs fully in-process for local/dev/demo.
- **Every JSON ENV** is parsed with **base64 → raw fallback** so raw JSON works in dev and base64 survives shells/Docker/CI.

---

## Quick start (local, no Firebase needed)

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env      # set RTDB_MODE=memory for a credential-free demo
npm run build && npm start # or: npm run dev
# → http://localhost:8080/health
```

Minimal demo `.env`:
```env
PORT=8080
LOG_FORMAT=pretty
API_SECRET=change-me-super-secret
RTDB_MODE=memory
EXEC_HANDLERS_DIR=./handlers
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local  # BACKEND_URL + API_SECRET (matching the backend)
npm run dev                 # → http://localhost:3000
```

---

## Backend API (all under `/api`, guarded by `x-api-secret`)

**Resources** (`<type>` ∈ `accounts` | `github-tokens` | `azure-pats`):
```
GET/POST         /api/<type>                # list (filter ?tag=&project=&collection=&q=) / create
GET/PATCH/DELETE /api/<type>/:id            # read / update / delete
POST             /api/<type>/batch-import   # JSON/CSV import (per-row validation report)
GET              /api/<type>/batch-export   # JSON/CSV export
```

**Taxonomy:** `GET/POST/PATCH/DELETE /api/{tags|projects|collections}[/:id]`

**Cronjobs:**
```
GET   /api/jobs?accountId=&tag=&project=&collection=
POST  /api/jobs                     # create on cronjob.org + mirror to RTDB
GET   /api/jobs/:jobId              # detail incl. nextRunAt
PATCH /api/jobs/:jobId              # schedule/url/tags/project/collection
POST  /api/jobs/:jobId/enable       # resume
POST  /api/jobs/:jobId/disable      # pause
DELETE /api/jobs/:jobId
GET   /api/jobs/:jobId/logs         # detailed execution history (mirrored)
POST  /api/jobs/sync?accountId=     # pull all jobs from cronjob.org
```

**Executor:**
```
POST /api/exec/file/:name   # run a .mjs/.js handler with the request body as data
POST /api/exec/fn/:name     # run a registered fn handler
POST /api/exec/enqueue      # push a job into the RTDB queue (async)
GET  /api/exec/queue        # queue listing
GET  /api/exec/:execId      # exec status + output + log
GET  /api/exec/handlers     # available handlers
```

**Logs:** `GET /api/logs/exec`, `GET /api/logs/jobs[?jobId=]`

---

## Executor & queue

- Handlers live in `backend/handlers/` — each `.mjs`/`.js` file `export default async (data, ctx) => result`.
- `EXEC_ALLOWED` whitelists handler names (empty = allow all in the dir). Runs with `EXEC_TIMEOUT_MS` timeout, output captured and logged.
- The RTDB queue (`/exec-queue`) is **FIFO by push key**, single-consumer, marks `pending → processing → done|failed`, **resumes dangling `processing` jobs after restart**, and is **idempotent by push key**.

## Security

- Secrets (cronjob.org keys, GitHub tokens, Azure PATs) are **masked** in every response (last-4), and optionally **AES-256-GCM encrypted at rest** via `SECRET_ENCRYPTION_KEY`.
- API secret is required for every `/api` call and never leaves the server.

---

## Tests (Definition of Done — all green)

```bash
cd backend && npm test          # 50 tests
```

Covers: `parseEnv` (raw/base64/broken/garbage), RTDB auth resolver, resource CRUD + masking + encryption, batch import/export round-trips, taxonomy, executor registry/runner (whitelist, timeout, capture), queue (FIFO, resume, idempotency, live subscription), API-secret guard, job management vs the **fake cronjob.org emulator**, exec-over-HTTP, and a full **end-to-end smoke** scenario.

See [`backend/DEPLOY.md`](./backend/DEPLOY.md) for production deployment, ENV table and RTDB security rules.
