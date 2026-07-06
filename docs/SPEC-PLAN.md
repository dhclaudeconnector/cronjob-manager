# Spec & Plan: Cronjob.org Multi-Account Manager + Executor (Node.js + Firebase RTDB)

# [Cronjob.org](http://Cronjob.org) Multi-Account Manager + Executor
> Dịch vụ Node.js quản lý **nhiều tài khoản** [**cronjob.org**](http://cronjob.org), **nhiều GitHub token**, **nhiều Azure PAT** dưới dạng danh sách có **tag / project / collection**, đầy đủ **API CRUD + batch import/export**. Quản lý toàn bộ cronjob đã tạo (ngưng, xóa, giờ chạy kế tiếp, gắn tag/project/collection, xem log chi tiết từng job). Kèm 1 **executor** nhận HTTP từ cronjob (hoặc hệ thống khác) và **thực thi luôn file/hàm** với data bắn vào (ví dụ file `.mjs`), cộng thêm **queue job đọc từ RTDB** để thực thi. Database dùng **Google Realtime Database (RTDB)**, cấu hình qua ENV (auth secret **hoặc** credentials JSON). Frontend **không tự auth** (đã có tầng khác lo), dùng **tinyauth**; **mọi API frontend đều gọi qua 1 API backend riêng kèm API secret**. Mọi ENV có **fallback base64 → raw**. Log chi tiết. Đầy đủ **spec, README, deploy, ENV** và **test unit + test case + emulator server** mô phỏng hệ thống thật là điều kiện hoàn thành.
* * *
## 1\. Mục tiêu & phạm vi
**Bài toán:** Vận hành nhiều tài khoản [cronjob.org](http://cronjob.org) song song, mỗi tài khoản có nhiều job. Đồng thời quản lý kho **GitHub token** và **Azure PAT** để các job/executor dùng khi cần gọi API provider. Tất cả gom về 1 backend duy nhất, phân loại bằng tag/project/collection, thao tác qua API CRUD chuẩn, và có 1 executor nhận HTTP để chạy file/hàm theo data.

**Yêu cầu cốt lõi:**
1. Quản lý **3 loại credential/resource**: (a) **tài khoản** [**cronjob.org**](http://cronjob.org), (b) **GitHub token**, (c) **Azure PAT**. Mỗi loại là 1 danh sách riêng.
2. Mỗi item có **tag\[\], project, collection** để phân loại/lọc. Đầy đủ **API CRUD** cho cả 3 loại.
3. **Batch import / export** cho cả 3 loại (JSON/CSV), có validate + báo cáo lỗi từng dòng.
4. **Quản lý cronjob đã tạo** trên [cronjob.org](http://cronjob.org): list, tạo, **ngưng (enable/disable)**, **xóa**, xem **giờ chạy kế tiếp (next run)**, gắn **tag/project/collection**, chỉnh cấu hình.
5. **Xem log chi tiết từng job**: lịch sử execution, status code, thời gian chạy, duration, response, lý do fail.
6. **Executor thực thi động**: nhận HTTP (từ [cronjob.org](http://cronjob.org) hoặc hệ thống khác) → **chạy file (****`.mjs`****/****`.js`****) hoặc hàm** với data trong request. Ví dụ: POST data vào `/exec/file/<name>` → import & chạy file đó với payload.
7. **Queue từ RTDB**: có path queue trong RTDB, executor lắng nghe và thực thi từng job trong đó (durable, resume sau restart).
8. **Database = Google RTDB**, cấu hình qua ENV: **auth secret HOẶC service-account credentials JSON** (chọn 1, có fallback rõ ràng).
9. **Frontend không tự auth** (tầng khác đã xử lý). Dùng **tinyauth**. Có ENV cấu hình **API secret** để gọi backend.
10. **Mọi API frontend đều có 1 API backend riêng** đứng ra gọi, kèm **API secret** (frontend không gọi thẳng [cronjob.org](http://cronjob.org) / provider).
11. **Mọi ENV** parse có **fallback base64 → raw** (dán JSON thô lúc dev, base64 lúc prod/CI không vỡ).
12. **Log chi tiết** toàn bộ vòng đời request/job/execution.
13. **Test đầy đủ là điều kiện hoàn thành**: unit từng case + integration + **emulator server** mô phỏng [cronjob.org](http://cronjob.org) + RTDB emulator.
14. Đầy đủ **spec, README, hướng dẫn deploy, bảng ENV chi tiết**.

**Ngoài phạm vi (v1):** UI dashboard đẹp (chỉ cần frontend tối thiểu qua tinyauth), phân quyền người dùng (đã có tầng ngoài lo), tự động rotate token, multi-tenant billing.

* * *
## 2\. Kiến trúc tổng quan

```plain
[Tầng auth ngoài] --> [Frontend (tinyauth, KHÔNG tự auth)]
                              |  (mọi call kèm API secret)
                              v
                    [Backend API (Node.js/Fastify)]
         +-----------+-----------+-----------+------------------+
         |           |           |           |                  |
   [Resource CRUD] [Cronjob mgmt] [Executor] [Queue consumer] [Logs API]
         |           |             |            |                  |
         |     cronjob.org API   chạy file/hàm  lắng nghe RTDB   đọc log
         |     (per-account)     theo HTTP/queue  /exec-queue
         v
   [Google Realtime Database (RTDB)]  <-- nguồn sự thật: accounts, tokens, pats,
                                            jobs-meta, tags/projects/collections,
                                            exec-queue, logs
```

**Thành phần:**
*   **Frontend (tinyauth):** UI tối thiểu, KHÔNG tự xác thực người dùng (tầng ngoài lo). Mỗi request tới backend đính **API secret** (header). tinyauth chỉ để gate truy cập ở mức mỏng theo yêu cầu.
*   **Backend API:** service duy nhất tiếp xúc [cronjob.org](http://cronjob.org), provider và RTDB. Mọi endpoint frontend map 1-1 tới 1 handler backend, verify **API secret** trước khi làm gì.
*   **Resource layer:** CRUD cho 3 loại (accounts / github-tokens / azure-pats), kèm tag/project/collection, batch import/export.
*   **Cronjob manager:** wrapper trên [cronjob.org](http://cronjob.org) REST API, thao tác theo từng account (list/create/enable/disable/delete/next-run), đồng bộ metadata (tag/project/collection) và log về RTDB.
*   **Executor:** nhận HTTP, resolve target (file `.mjs` / hàm đã đăng ký) và **thực thi với payload**. Sandbox + timeout + capture output/log.
*   **Queue consumer:** subscribe path RTDB (`/exec-queue`), thực thi từng job durable, resume sau restart (giống mô hình FIFO push-key trong dịch vụ sync).
*   **Config layer:** `parseEnv` với fallback **base64 → raw**; RTDB auth qua **auth secret HOẶC credentials JSON**.
*   **Logger:** structured logging (pino) xuyên suốt, gắn `requestId`/`jobId`/`execId` để trace.

* * *
## 3\. Mô hình dữ liệu (RTDB)
RTDB là nguồn sự thật. Cấu trúc path đề xuất:

```plain
/accounts/<id>          # tài khoản cronjob.org
/github-tokens/<id>     # GitHub token
/azure-pats/<id>        # Azure PAT
/taxonomy/tags/<id>
/taxonomy/projects/<id>
/taxonomy/collections/<id>
/jobs/<accountId>/<jobId>   # metadata job (mirror cronjob.org + tag/project/collection)
/logs/jobs/<jobId>/<autoId>  # log execution từng job
/exec-queue/<pushKey>        # queue job cho executor
/logs/exec/<execId>          # log của executor
```

**Model chung cho 1 resource (3 loại share shape):**

```ts
interface ManagedResource {
  id: string;
  type: "cronjob_account" | "github_token" | "azure_pat";
  label: string;                 // tên gợi nhớ
  secret: string;                // token/PAT/API key/credentials (mã hoá at-rest nếu bật)
  meta?: Record<string, unknown>;// email account, org, scope...
  tags: string[];                // id tag
  project?: string;              // id project
  collection?: string;           // id collection
  createdAt: number;
  updatedAt: number;
  disabled?: boolean;
}
```

**Job metadata:**

```ts
interface CronJobMeta {
  id: string;                 // job id trên cronjob.org
  accountId: string;          // account sở hữu
  title: string;
  url: string;                // URL job gọi
  schedule: unknown;          // schedule object cronjob.org
  enabled: boolean;
  nextRunAt?: number;         // giờ chạy kế tiếp (epoch)
  lastStatus?: "ok" | "failed" | "pending";
  tags: string[];
  project?: string;
  collection?: string;
  updatedAt: number;
}
```

**Tag / Project / Collection:** 3 taxonomy độc lập, mỗi cái `{ id, name, color?, description? }`. Resource và job tham chiếu bằng id → lọc/nhóm dễ, đổi tên 1 chỗ.

* * *
## 4\. API Backend (đầy đủ CRUD)
Mọi endpoint đứng sau prefix `/api`, verify **API secret** (header `x-api-secret`) trước. Frontend không gọi [cronjob.org/provider](http://cronjob.org/provider) trực tiếp, chỉ gọi các endpoint này.

**4.1 Resource CRUD (áp cho** **`accounts`****,** **`github-tokens`****,** **`azure-pats`****):**

```plain
GET    /api/<type>                 # list + filter (?tag=&project=&collection=&q=)
GET    /api/<type>/:id             # chi tiết
POST   /api/<type>                 # tạo
PATCH  /api/<type>/:id             # sửa (label, secret, tags, project, collection, disabled)
DELETE /api/<type>/:id             # xóa
POST   /api/<type>/batch-import    # import JSON/CSV (validate từng dòng, trả report)
GET    /api/<type>/batch-export    # export JSON/CSV (?tag=&project=&collection=)
```

`<type> ∈ accounts | github-tokens | azure-pats`. Secret được che (masked) khi list, chỉ trả đầy đủ khi cần và có quyền.

**4.2 Taxonomy CRUD (tags / projects / collections):**

```plain
GET/POST/PATCH/DELETE  /api/tags[/:id]
GET/POST/PATCH/DELETE  /api/projects[/:id]
GET/POST/PATCH/DELETE  /api/collections[/:id]
```

**4.3 Cronjob management (theo account):**

```plain
GET    /api/jobs?accountId=&tag=&project=&collection=   # list job (mirror + meta)
POST   /api/jobs                                        # tạo job trên cronjob.org
GET    /api/jobs/:jobId                                 # chi tiết + nextRunAt
PATCH  /api/jobs/:jobId                                 # sửa schedule/url/tag/project/collection
POST   /api/jobs/:jobId/enable                          # bật (resume)
POST   /api/jobs/:jobId/disable                         # ngưng
DELETE /api/jobs/:jobId                                 # xóa
GET    /api/jobs/:jobId/logs                            # log chi tiết từng lần chạy
POST   /api/jobs/sync?accountId=                        # kéo lại toàn bộ job từ cronjob.org về RTDB
```

**4.4 Executor:**

```plain
POST   /api/exec/file/:name         # chạy file .mjs/.js đã đăng ký với body làm data
POST   /api/exec/fn/:name           # chạy hàm đã đăng ký với body làm data
POST   /api/exec/enqueue            # đẩy 1 job vào /exec-queue (RTDB) để chạy async
GET    /api/exec/:execId            # trạng thái + output + log của 1 lần exec
```

Endpoint `/api/exec/file/:name` chính là điểm [cronjob.org](http://cronjob.org) (hoặc hệ thống khác) bắn HTTP vào để **thực thi luôn** file với data đó.

* * *
## 5\. Executor: chạy file/hàm động + queue từ RTDB
**Mục tiêu:** nhận HTTP mang data → thực thi luôn 1 file/hàm với data đó. Hỗ trợ cả gọi trực tiếp (sync/async) lẫn qua queue RTDB.

**5.1 Registry:** thư mục `handlers/` chứa file `.mjs`/`.js`. Mỗi file export default 1 hàm `async (data, ctx) => result`. Khi khởi động, executor scan thư mục + build map `name → module path`. Có thể whitelist qua ENV `EXEC_ALLOWED=[...]` để tránh chạy file lạ.

**5.2 Luồng exec qua HTTP:**
1. Nhận `POST /api/exec/file/:name` (verify API secret).
2. Resolve `name` trong registry. Không có / không whitelist → 404 + log.
3. `import()` động module (cache theo mtime để hot-reload dev), lấy `default`.
4. Chạy trong wrapper có **timeout** (`EXEC_TIMEOUT_MS`) + capture stdout/stderr + try/catch.
5. Ghi log chi tiết (`execId`, name, thời gian, ok/fail, output preview) vào `/logs/exec` + trả kết quả.

**5.3 Queue từ RTDB:**
*   Path `/exec-queue/<pushKey>` chứa `{ target: {type:"file"|"fn", name}, data, status, createdAt }`.
*   Consumer subscribe `child_added` + quét backlog lúc khởi động, xử lý **FIFO theo push key** (single-consumer để giữ thứ tự), mark `processing → done|failed`.
*   **Resume sau restart:** reset node `processing` treo → `pending`, chạy tiếp key nhỏ nhất chưa `done`. Idempotency theo `pushKey`.
*   Job có thể được đẩy vào queue bởi `/api/exec/enqueue` HOẶC ghi thẳng vào RTDB ([cronjob.org](http://cronjob.org) bắn REST vào path, giống mô hình webhook→RTDB đã dùng).

**5.4 An toàn:** chạy handler với timeout + giới hạn (khuyến nghị `worker_threads` hoặc child process cô lập cho v1.1). Không log data nhạy cảm nếu `EXEC_LOG_PAYLOAD=false`. Whitelist file được phép chạy.

* * *
## 6\. Frontend + API secret (không auth)
*   **Không tự auth:** frontend giả định tầng ngoài (reverse proxy / gateway) đã xác thực. Dùng **tinyauth** làm cổng mỏng theo yêu cầu.
*   **API secret:** frontend đọc secret từ ENV build-time / runtime config, đính vào mọi call backend (header `x-api-secret`). Backend từ chối nếu thiếu/sai.
*   **1-1 backend proxy:** frontend KHÔNG gọi [cronjob.org/provider](http://cronjob.org/provider) trực tiếp. Mỗi hành động UI map tới 1 endpoint `/api/...`; backend mới là bên giữ token account/PAT và gọi ra ngoài. Token/PAT không bao giờ lộ ra client.
*   **tinyauth ENV:** `TINYAUTH_ENABLED`, `TINYAUTH_USERS` (hoặc secret), `API_SECRET` (secret dùng chung frontend↔backend).

* * *
## 7\. Cấu hình RTDB + ENV (fallback base64 → raw)
**7.1 RTDB auth (2 chế độ, chọn 1):**

```env
FIREBASE_DB_URL=https://<db>.firebaseio.com

# Cách A: auth secret (legacy DB secret / token)
FIREBASE_AUTH_SECRET=

# Cách B: service account credentials JSON (ưu tiên nếu có)
FIREBASE_SERVICE_ACCOUNT=   # JSON thô, base64, hoặc path tới file
```

Resolver: nếu có `FIREBASE_SERVICE_ACCOUNT` → dùng credentials JSON (Admin SDK); không có thì fallback về `FIREBASE_AUTH_SECRET`. Thiếu cả 2 → fail-fast báo rõ.

**7.2** **`parseEnv`** **với fallback base64 → raw** (áp cho MỌI ENV, đặc biệt ENV kiểu JSON):

1. Lấy raw value.
2. **Thử base64 trước** (nếu match regex base64 hợp lệ): `Buffer.from(v,"base64").toString("utf8")` rồi parse (JSON nếu cần). OK → dùng.
3. **Fallback raw:** dùng/parse trực tiếp chuỗi gốc.
4. Cả 2 fail → throw kèm tên biến + preview (không lộ secret).

Nhờ vậy dev dán thô, prod/CI dùng base64 không vỡ qua shell/Docker.

**7.3 Bảng ENV chính:**

```env
# --- Server ---
PORT=8080
LOG_LEVEL=debug            # trace|debug|info|warn|error
LOG_FORMAT=json            # json | pretty

# --- Auth giữa frontend & backend ---
API_SECRET=                # secret bắt buộc cho mọi /api call
TINYAUTH_ENABLED=true
TINYAUTH_USERS=            # cấu hình tinyauth (JSON, base64-able)

# --- Firebase RTDB ---
FIREBASE_DB_URL=
FIREBASE_AUTH_SECRET=      # cách A
FIREBASE_SERVICE_ACCOUNT=  # cách B (ưu tiên) - JSON/base64/path
RTDB_EXEC_QUEUE_PATH=/exec-queue

# --- cronjob.org ---
CRONJOB_API_BASE=https://api.cron-job.org
# API key per-account nằm trong RTDB /accounts, KHÔNG hardcode ở đây

# --- Executor ---
EXEC_HANDLERS_DIR=./handlers
EXEC_ALLOWED=[]            # whitelist tên file/hàm được chạy; rỗng = cho tất cả trong dir
EXEC_TIMEOUT_MS=30000
EXEC_CONCURRENCY=3
EXEC_LOG_PAYLOAD=false     # cẩn thận secret trong data

# --- Bảo mật secret at-rest (tùy chọn) ---
SECRET_ENCRYPTION_KEY=     # nếu set, mã hoá token/PAT trước khi ghi RTDB
```

Mọi ENV kiểu JSON (`TINYAUTH_USERS`, `EXEC_ALLOWED`, `FIREBASE_SERVICE_ACCOUNT`...) đi qua `parseEnv` → validate zod, fail-fast lúc khởi động.

* * *
## 8\. Log chi tiết
Structured logging (pino), gắn id xuyên suốt để trace:
*   **API request:** `requestId`, method, path, verify API secret pass/fail, thời gian, status.
*   **Resource CRUD:** thao tác, loại resource, id, ai gọi; KHÔNG log giá trị secret (chỉ log masked/last4).
*   **Cronjob manager:** account, jobId, hành động (create/enable/disable/delete/sync), phản hồi [cronjob.org](http://cronjob.org), nextRunAt.
*   **Job execution log:** mirror từ [cronjob.org](http://cronjob.org) về `/logs/jobs/<jobId>` (status code, duration, response snippet, fail reason).
*   **Executor:** `execId`, target name, nguồn (http/queue), thời gian chạy, ok/fail, output preview, timeout/exception.
*   **Queue:** push key, chuyển trạng thái, resume (số node reset), backlog length.
*   **Lỗi:** stack trace + context đầy đủ, gắn id để đối chiếu.

`LOG_FORMAT=pretty` khi dev, `json` khi prod. `EXEC_LOG_PAYLOAD` kiểm soát log data.

* * *
## 9\. Cấu trúc dự án

```plain
cronjob-manager/
├─ package.json
├─ src/
│  ├─ index.ts               # bootstrap server + queue consumer
│  ├─ server.ts              # Fastify app, middleware verify API secret
│  ├─ routes/
│  │  ├─ resources.ts        # CRUD 3 loại + batch import/export
│  │  ├─ taxonomy.ts         # tags/projects/collections CRUD
│  │  ├─ jobs.ts             # cronjob management
│  │  └─ exec.ts             # executor endpoints
│  ├─ cronjob/client.ts      # wrapper cronjob.org REST (per-account key)
│  ├─ executor/
│  │  ├─ registry.ts         # scan handlers dir + whitelist
│  │  ├─ runner.ts           # import động + timeout + capture
│  │  └─ queue.ts            # RTDB /exec-queue consumer (FIFO, resume)
│  ├─ db/rtdb.ts             # kết nối RTDB (auth secret | service account)
│  ├─ config/env.ts          # parseEnv (base64→raw) + zod
│  ├─ lib/importExport.ts    # JSON/CSV batch import/export + report
│  ├─ lib/crypto.ts          # mã hoá secret at-rest (tùy chọn)
│  └─ logger.ts              # pino
├─ handlers/                 # file .mjs/.js executor chạy động (ví dụ mẫu)
├─ frontend/                 # UI tối thiểu + tinyauth, đính API secret
├─ test/
│  ├─ fixtures/              # payload cronjob.org, sample handlers, import files
│  ├─ unit/                  # env-parse, importExport, registry, runner, taxonomy
│  ├─ integration/           # CRUD e2e, jobs mgmt vs emulator, queue resume
│  └─ emulator/              # cronjob.org fake server + RTDB emulator harness
├─ README.md
├─ DEPLOY.md
└─ .env.example
```

* * *
## 10\. Kế hoạch thực hiện (milestones)
**M1 — Scaffold & config an toàn (1 ngày)**
*   Init TS + Fastify + pino. `parseEnv` fallback **base64 → raw** + zod, fail-fast. RTDB connector 2 chế độ (auth secret | service account). Unit test parse.

**M2 — RTDB data layer + taxonomy (1 ngày)**
*   Repo layer đọc/ghi RTDB. CRUD tags/projects/collections. Unit test.

**M3 — Resource CRUD 3 loại + batch import/export (2 ngày)**
*   CRUD accounts/github-tokens/azure-pats, filter theo tag/project/collection, mask secret, mã hoá at-rest tùy chọn. Import/export JSON/CSV + report lỗi từng dòng. Unit test.

**M4 — Middleware API secret + frontend tinyauth (1 ngày)**
*   Verify `x-api-secret` mọi `/api`. Frontend tối thiểu qua tinyauth, đính secret, proxy 1-1. Test từ chối khi thiếu/sai secret.

**M5 —** [**Cronjob.org**](http://Cronjob.org) **client + job management (2.5 ngày)**
*   Wrapper REST per-account: list/create/enable/disable/delete/next-run. Sync job + meta (tag/project/collection) về RTDB. Mirror execution log từng job. Integration test vs emulator [cronjob.org](http://cronjob.org).

**M6 — Executor: chạy file/hàm động (2 ngày)**
*   Registry scan `handlers/` + whitelist. Runner import động + timeout + capture + log. Endpoint `/api/exec/file|fn`. Unit + integration test với handler mẫu (bao gồm file `.mjs`).

**M7 — Queue consumer từ RTDB (1.5 ngày)**
*   `/exec-queue` FIFO theo push key, single-consumer, mark status, resume sau crash, idempotency. Integration test kill-resume.

**M8 — Logging chi tiết (0.5 ngày)**
*   Trace requestId/jobId/execId xuyên suốt, mask secret, format json/pretty.

**M9 — Emulator server + smoke (1.5 ngày)**
*   Fake [cronjob.org](http://cronjob.org) server (list/create/enable/disable/delete/logs) + RTDB emulator harness. Smoke: tạo account → tạo job → disable → xem log → bắn HTTP exec file → enqueue queue → assert chạy đúng.

**M10 — Test đầy đủ, docs & hardening (2 ngày)**
*   Hoàn tất coverage theo Definition of Done. README + DEPLOY + `.env.example`. Rate-limit, alerting, đóng gói.

**Tổng ước tính: ~15 ngày công.**

* * *
## 11\. Definition of Done (test là điều kiện hoàn thành)
Chỉ coi là xong khi test xanh hết trong CI:

**Unit (từng trường hợp):**
*   `parseEnv`: JSON thô hợp lệ; base64 hợp lệ; chuỗi vỡ dấu nháy (base64 cứu); rác → throw có tên biến.
*   RTDB auth resolver: có service account → dùng; chỉ có auth secret → fallback; thiếu cả 2 → fail rõ.
*   Resource CRUD: create/read/update/delete từng loại; filter theo tag/project/collection; mask secret khi list.
*   Batch import/export: file hợp lệ; dòng lỗi → report đúng vị trí; round-trip export→import.
*   Executor registry + runner: resolve file/hàm; không whitelist → chặn; timeout → fail có lý do; capture output.
*   Taxonomy CRUD + tham chiếu (đổi tên tag phản ánh khi list).

**Integration:**
*   Job management vs emulator: create → list → disable → enable → delete → nextRunAt đúng; mirror log về RTDB.
*   Verify API secret: thiếu/sai → 401; đúng → pass.
*   Queue FIFO đúng thứ tự push key; kill giữa chừng → resume tiếp, không trùng/không mất.
*   Exec qua HTTP: POST data vào file `.mjs` → chạy đúng với data, trả kết quả + log.

**Emulator / Smoke (tự động):**
*   Spin **fake** [**cronjob.org**](http://cronjob.org) **server** + **RTDB emulator**, chạy kịch bản đầu-cuối: tạo account → tạo job → disable → xem log → exec file qua HTTP → enqueue queue → assert. Chạy trong CI không cần dịch vụ thật.

* * *
## 12\. Deploy (tóm tắt, chi tiết ở [DEPLOY.md](http://DEPLOY.md))
*   **Build:** `npm run build` (tsup) → `dist/`. Frontend build riêng.
*   **Run:** `node dist/index.js` (chạy cả API server + queue consumer). Có thể tách consumer thành process riêng nếu tải cao.
*   **ENV:** copy `.env.example` → `.env`, điền RTDB (auth secret hoặc service account), `API_SECRET`, tinyauth, executor. Prod khuyến nghị base64 cho ENV JSON.
*   **RTDB security rules:** khóa các path, chỉ backend (service account) đọc/ghi; nếu để [cronjob.org](http://cronjob.org) bắn thẳng vào `/exec-queue` thì chỉ mở quyền ghi đúng path đó + auth token trong URL.
*   **Container:** Dockerfile multi-stage; healthcheck `GET /health`; mount handlers dir hoặc bake vào image.
*   **Scale:** API stateless scale ngang; queue consumer giữ **single-consumer** để không đảo thứ tự (hoặc shard theo path).

* * *
## 13\. Rủi ro & cách xử lý
*   **Frontend không auth** → ai có API secret là gọi được. **Xử lý:** dựa vào tầng gateway ngoài + API secret bắt buộc + tinyauth mỏng + rotate secret; không expose token/PAT ra client.
*   **Executor chạy file động** → nguy cơ RCE nếu chạy file lạ. **Xử lý:** whitelist `EXEC_ALLOWED`, chỉ scan `handlers/` tin cậy, timeout, (v1.1) cô lập bằng worker/child process, không log payload nhạy cảm.
*   **Secret token/PAT trong RTDB** → lộ nếu rule lỏng. **Xử lý:** RTDB rules chặt (chỉ service account), tùy chọn mã hoá at-rest `SECRET_ENCRYPTION_KEY`, mask khi trả API.
*   **ENV JSON vỡ qua shell/CI** → **Xử lý:** `parseEnv` fallback base64 → raw, fail-fast báo rõ.
*   [**cronjob.org**](http://cronjob.org) **rate limit / lỗi API** → **Xử lý:** retry backoff trong client, cache job list ở RTDB, sync định kỳ thay vì gọi live mỗi request.
*   **Queue đảo thứ tự / mất job** → **Xử lý:** push key FIFO + single-consumer + resume reset `processing`→`pending` + idempotency theo key.
*   **Crash giữa lúc exec** → **Xử lý:** trạng thái job trong RTDB + idempotency; resume chỉ chạy lại job chưa `done`.
*   **RTDB queue phình** → **Xử lý:** dọn node `done`/`failed` (TTL hoặc move `/archive`).