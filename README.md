# OpsPulse — Cloud Incident Command, SLA & Runbook Console

> **MERN Stack Full-Stack Engineering Assignment** · **Day-1 Milestone: 50% Complete**

OpsPulse is an internal Site Reliability Engineering (SRE) command console for tracking production incidents, enforcing severity-based SLA acknowledgement and resolution windows, linking operational runbooks, and monitoring service reliability metrics in real time.

---

## Milestone Status (50% Day-1 Complete)

This repository represents the **Day-1 (50%) milestone**: a verified backend API, SLA evaluation engine, MongoDB persistence & seed layer, automated server/client test suites, and an authenticated React Command Center shell.

| Track | Day-1 Status (Complete) | Day-2 Roadmap (Planned) |
| :--- | :--- | :--- |
| **Backend & Data Layer** | Express ESM API, 4 Mongoose models (`User`, `Incident`, `IncidentEvent`, `Runbook`), Zod validators, JWT auth, structured error envelope | Role-based permissions polish, optional live SSE/polling enhancements, production hardening |
| **SLA Engine** | Pure `SEV-1`–`SEV-4` ack/resolve target calculation, transition matrix enforcement, and 5-state SLA evaluation (`on_track`, `at_risk`, `breached`, `met`, `breached_resolved`) | Automated escalation hooks and SLA breach audit filters across UI |
| **Seed & Database** | Idempotent MongoDB seeder (`2` users, `4` runbooks, `8` incidents `INC-101`–`INC-108`, chronological timeline events) | Additional historical postmortem fixtures if needed |
| **Frontend UI** | Dark-slate SRE console shell, Login (with 1-click Demo Login), Register, Protected Routes, and live **Operations Command Center** dashboard | Full `/incidents` filterable queue + Declare modal, `/incidents/:id` timeline & status transition workspace, `/runbooks` & `/runbooks/:id` markdown/checklist playbook console |
| **Testing & QA** | Server unit & integration Vitest suite (`opspulse_test`), Client Vitest + RTL suite, Vite production build | Expanded Day-2 UI integration tests & full end-to-end verification |
| **CodeZero (`frigga.code0`)** | Checkpoints 1–2 completed in VS Code on Day-1 SLA, error middleware, schema indexes & unit tests | Checkpoints 3–5 scheduled for Day-2 UI, test expansion, and Visual Git Client workflow |

---

## Architecture & Tech Stack

### Stack

- **Frontend:** React 19, Vite 6/7 (`@vitejs/plugin-react`), Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, `lucide-react`
- **Backend:** Node.js (ESM), Express 4, Mongoose 8, Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `morgan`, `dotenv`
- **Database:** MongoDB (`opspulse` for development/seeding, `opspulse_test` for isolated integration tests)
- **Testing:** Vitest, Supertest, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`

### System Flow

```mermaid
flowchart LR
  UI["React 19 + Vite Client\n(Tailwind CSS v4 · :5173)"] -->|"/api/* proxy + Bearer JWT"| API["Express 4 REST API\n(server/src/app.js · :5000)"]
  API --> Auth["Auth & Zod Validation\n(bcryptjs · JWT · Middleware)"]
  API --> SLA["SLA Evaluation Engine\n(SEV-1..4 · Ack & Resolve)"]
  API --> Analytics["Analytics Aggregator\n(Compliance · MTTR · Top Services)"]
  Auth --> DB[("MongoDB\n(opspulse / opspulse_test)")]
  SLA --> DB
  Analytics --> DB
```

### Repository Layout

```text
Frigga_Assignment/
├── .gitignore
├── package.json                       # Root orchestration scripts (install:all, dev, seed, test, build)
├── README.md
├── client/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js                 # Dev proxy (/api -> http://localhost:5000) & Vitest jsdom config
│   └── src/
│       ├── App.jsx                    # Routes: /login, /register, /dashboard, /incidents/*, /runbooks/*
│       ├── index.css
│       ├── main.jsx
│       ├── api/                       # Fetch client & endpoint wrappers (auth, incidents, runbooks, analytics)
│       ├── components/                # Layout, ProtectedRoute, MetricCard, Badges, SlaTimerBadge, EmptyState
│       ├── context/AuthContext.jsx    # JWT persistence & session hydration via /api/auth/me
│       ├── pages/                     # Login, Register, Dashboard (live) + Incidents/Runbooks Day-2 shells
│       ├── tests/                     # LoginPage, DashboardPage, SlaTimerBadge Vitest/RTL suites
│       └── utils/                     # Client SLA countdown mirror & relative time/MTTR formatters
└── server/
    ├── .env.example                   # Environment template (copy to server/.env locally)
    ├── package.json
    ├── vitest.config.js               # Node test environment (15s timeout)
    └── src/
        ├── app.js                     # Express app factory (createApp)
        ├── server.js                  # HTTP entrypoint & MongoDB connection bootstrap
        ├── config/                    # Env loader & Mongoose connect/disconnect helpers
        ├── controllers/               # auth, incident, runbook, analytics route handlers
        ├── middleware/                # Bearer JWT guard, Zod validator, 404 & error normalizer
        ├── models/                    # User, Incident, IncidentEvent, Runbook schemas
        ├── routes/                    # /api/auth, /api/incidents, /api/runbooks, /api/analytics
        ├── seed/seedData.js           # Idempotent MongoDB seed runner
        ├── services/slaService.js     # Pure SLA windows, transition matrix, evaluateSla()
        ├── tests/                     # slaService & errorMiddleware unit tests plus MongoDB integration tests (opspulse_test)
        ├── utils/                     # ApiError, asyncHandler, JWT sign/verify helpers
        └── validators/                # Zod schemas for auth, incidents, and runbooks
```

---

## Implemented Features & API Endpoints (Day 1)

### SLA Policy Engine (`server/src/services/slaService.js` & `client/src/utils/sla.js`)

Every incident is assigned acknowledgement and resolution deadlines on creation (and recalculated if severity changes):

| Severity | Ack Window | Resolve Window | `at_risk` Threshold |
| :--- | :--- | :--- | :--- |
| **SEV-1** | 15 minutes | 120 minutes (2h) | <= 25% of active window remaining |
| **SEV-2** | 30 minutes | 240 minutes (4h) | <= 25% of active window remaining |
| **SEV-3** | 120 minutes (2h) | 1440 minutes (24h) | <= 25% of active window remaining |
| **SEV-4** | 480 minutes (8h) | 4320 minutes (72h) | <= 25% of active window remaining |

- **Evaluated SLA States:** `on_track`, `at_risk`, `breached`, `met`, `breached_resolved`
- **Active Target Switching:** Open unacknowledged incidents (`status === 'open'` and `acknowledgedAt === null`) track `ackDueAt` (`activeTarget: 'ack'`); once acknowledged or progressed, evaluation switches to `resolveDueAt` (`activeTarget: 'resolve'`), and resolved incidents record `mttrMinutes` (`activeTarget: 'completed'`).
- **Allowed Lifecycle Transitions:**
  - `open` -> `investigating`, `mitigated`, `resolved`
  - `investigating` -> `open`, `mitigated`, `resolved`
  - `mitigated` -> `investigating`, `resolved`
  - `resolved` -> `investigating`

### REST API Endpoints

All protected endpoints expect `Authorization: Bearer <jwt>` and return normalized errors in the shape `{ error: { code, message, details? } }`.

| Group | Method & Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public | Returns `{ ok, status, db }` connectivity state |
| **Auth** | `POST /api/auth/register` | Public | Registers responder (`engineer` or `lead`), hashes password with `bcryptjs`, returns `{ token, user }` |
| **Auth** | `POST /api/auth/login` | Public | Authenticates credentials, returns `{ token, user }` |
| **Auth** | `POST /api/auth/demo` | Public | Signs in (or provisions) the seeded demo engineer (`demo@opspulse.dev`), returns `{ token, user }` |
| **Auth** | `GET /api/auth/me` | Bearer | Returns current authenticated `{ user }` profile |
| **Auth** | `GET /api/auth/users` | Bearer | Lists responder accounts (`name`, `email`, `role`, `createdAt`) |
| **Incidents** | `GET /api/incidents` | Bearer | Paginated list (`page`, `limit`, `sort`) with filters (`status`, `severity`, `service`, `slaStatus`, `q`) and live `slaEvaluation` |
| **Incidents** | `POST /api/incidents` | Bearer | Creates incident with sequential `INC-XXX` key, `slaTargets`, and `created` `IncidentEvent` |
| **Incidents** | `GET /api/incidents/:id` | Bearer | Returns `{ incident, events }` with populated users, linked runbook summary, and chronological events |
| **Incidents** | `PATCH /api/incidents/:id` | Bearer | Enforces lifecycle transitions, updates ack/mitigated/resolved timestamps, links runbooks/assignees, logs `IncidentEvent`s |
| **Incidents** | `POST /api/incidents/:id/notes` | Bearer | Appends a `note_added` timeline event (`201 { event }`) |
| **Incidents** | `DELETE /api/incidents/:id` | Bearer | Deletes incident and cascades `IncidentEvent` cleanup |
| **Runbooks** | `GET /api/runbooks` | Bearer | Paginated runbook search (`service`, `severityScope`, `tag`, `q`) |
| **Runbooks** | `POST /api/runbooks` | Bearer | Creates operational runbook with markdown body and ordered CLI `checklist` steps |
| **Runbooks** | `GET /api/runbooks/:id` | Bearer | Returns `{ runbook, linkedIncidents }` |
| **Runbooks** | `PATCH /api/runbooks/:id` | Bearer | Updates runbook metadata, markdown playbook, or checklist |
| **Runbooks** | `DELETE /api/runbooks/:id` | Bearer | Deletes runbook and unlinks `linkedRunbook` from referencing incidents |
| **Analytics** | `GET /api/analytics/summary` | Bearer | Computes `{ totals, slaComplianceRate, avgMttrMinutes, bySeverity, byStatus, topServices }` |

### Day-1 Frontend Views (`client/src/`)

- **Authentication (`/login`, `/register`):** Form validation, API error banners, role selector (`engineer` / `lead`), and one-click **Demo Engineer Login**.
- **Operations Command Center (`/dashboard`):** Live KPI `MetricCard`s (Active Incidents, SLA Breached/At-Risk, SLA Compliance %, Avg MTTR), Severity Distribution bars, Lifecycle Pipeline counts, Top Affected Services, and the Recent Incident Queue table with `SeverityBadge`, `StatusBadge`, and live `SlaTimerBadge` countdowns.
- **Day-2 Route Shells (`/incidents`, `/incidents/:id`, `/runbooks`, `/runbooks/:id`):** Protected navigation layout and structured placeholder workspaces ready for Day-2 full CRUD and interactive runbook checklists.

---

## Local Setup, Seeding, Running & Testing

### Prerequisites

- **Node.js** `v20+` (developed on Node v22 + npm 11)
- **MongoDB Community Server** running locally on `mongodb://127.0.0.1:27017`

### 1. Install Dependencies

```powershell
npm run install:all
```

### 2. Configure Environment Variables

Copy the example environment file into `server/.env` (never commit `server/.env` — it is ignored by `.gitignore`):

**Windows PowerShell:**

```powershell
Copy-Item server/.env.example server/.env
```

**macOS / Linux:**

```bash
cp server/.env.example server/.env
```

Default values in `server/.env.example`:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/opspulse
JWT_SECRET=opspulse_dev_secret_change_in_prod
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

### 3. Seed MongoDB

Populate the local `opspulse` database idempotently with sample responders, 4 cloud runbooks, 8 realistic incidents (`INC-101`–`INC-108`), and chronological timeline events:

```powershell
npm run seed
```

**Seeded Responder Credentials:**

- **Demo Engineer (also available via 1-click Login button):** `demo@opspulse.dev` / `DemoPass123!` (`role: engineer`)
- **On-Call Lead:** `oncall@opspulse.dev` / `OncallPass123!` (`role: lead`)

### 4. Run the Full-Stack Dev Environment

Starts Express API (`http://localhost:5000`) and Vite React client (`http://localhost:5173`, proxying `/api` to `:5000`):

```powershell
npm run dev
```

Or run them separately:

```powershell
npm run dev:server
npm run dev:client
```

### 5. Run Tests & Production Build

- **Backend unit & integration tests** (targets isolated `mongodb://127.0.0.1:27017/opspulse_test` database):

  ```powershell
  npm --prefix server test
  ```

- **Frontend component tests** (Vitest + React Testing Library in `jsdom`):

  ```powershell
  npm --prefix client test
  ```

- **Frontend production bundle verification:**

  ```powershell
  npm --prefix client run build
  ```

---

## AI Development Experience — CodeZero (`frigga.code0`)

This project uses **5 CodeZero (`frigga.code0`) checkpoints** inside VS Code across Day 1 and Day 2 for architecture trace, optimization review, test verification, UI generation, and Git delivery:

| Checkpoint | Phase | Scope & Outcome | Status |
| :--- | :--- | :--- | :--- |
| **Checkpoint 1** | **Day 1 (Completed)** | CodeZero traced `server/src/services/slaService.js` + `server/src/controllers/analyticsController.js` and audited `server/src/middleware/errorMiddleware.js`, adding `VersionError` (`409 CONFLICT`) and `entity.too.large` (`413 PAYLOAD_TOO_LARGE`) normalization branches. | Completed |
| **Checkpoint 2** | **Day 1 (Completed)** | CodeZero audited the Mongoose schema contracts (`Incident`, `IncidentEvent`, `Runbook`, `User`) and added indexes on `IncidentEvent.actor` and `Incident` (`updatedAt: -1`, SLA due-date targets), followed by index tightening and pure Vitest unit coverage in `server/src/tests/errorMiddleware.test.js`. | Completed |
| **Checkpoint 3** | **Day 2 (Scheduled)** | CodeZero-assisted React UI generation for the full filterable Incident Queue (`/incidents`), Incident Detail remediation timeline (`/incidents/:id`), and Runbook Playbook checklist viewer (`/runbooks/:id`). | Scheduled for Day 2 |
| **Checkpoint 4** | **Day 2 (Scheduled)** | CodeZero test generation and regression review covering Day-2 CRUD modals, status transition controls, runbook linking, and frontend integration scenarios. | Scheduled for Day 2 |
| **Checkpoint 5** | **Day 2 (Scheduled)** | CodeZero Visual Git Client inspection for Day-2 diff review, staging hygiene checks, and final milestone release commit/push. | Scheduled for Day 2 |

### Checkpoints 1–2 Verification & Tightening Notes

- **CodeZero Trace & Edits:** Traced SLA evaluation from `slaService.js` into `analyticsController.js`, added `VersionError` (`409 CONFLICT` with `{ version }`) and `entity.too.large` (`413 PAYLOAD_TOO_LARGE`) handlers to `server/src/middleware/errorMiddleware.js`, and added `actor` indexing on `server/src/models/IncidentEvent.js` plus timestamp/SLA indexing on `server/src/models/Incident.js`.
- **Intentional SLA Behavior Confirmed:** Verified that `evaluateSla()` returning `ackBreached: true` alongside `activeTarget: 'resolve'` (`on_track` or `at_risk`) in `server/src/services/slaService.js` is intentional rather than a bug: once a late-acknowledged incident enters `investigating`/`mitigated`, historical `ackBreached` stays `true` while live SLA countdown tracks `resolveDueAt`.
- **Index Coverage Tightened:** Cross-checking `SORT_FIELD_MAP` in `server/src/controllers/incidentController.js` caught that a compound `{ 'slaTargets.ackDueAt': 1, 'slaTargets.resolveDueAt': 1 }` index would not serve standalone `resolveDueAt` sorts (`sort=resolveDueAt` / `-resolveDueAt`). Split it into standalone indexes (`slaTargets.ackDueAt: 1`, `slaTargets.resolveDueAt: 1`, `createdAt: -1`, `updatedAt: -1`) in `server/src/models/Incident.js`.
- **Vitest Root Failure Diagnosis & Unit Coverage:** Diagnosed why running `npx vitest run` at the workspace root failed client JSX tests (root lacks the `environment: 'jsdom'`, `@vitejs/plugin-react`, and `setupFiles` configuration in `client/vite.config.js`, so client tests must run via `npm --prefix client test`), and added dedicated DB-free unit tests in `server/src/tests/errorMiddleware.test.js` covering `VersionError`, `entity.too.large` (with `limit`, `length` fallback, and omitted), `entity.parse.failed`, `CastError`, and duplicate key `11000`.

> **Note:** Checkpoints 1–2 are complete and verified on the Day-1 codebase; Checkpoints 3–5 remain scheduled for Day-2 development.
