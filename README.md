# OpsPulse — Cloud Incident Command, SLA & Runbook Console

OpsPulse is a full-stack incident command, SLA tracking, and operational runbook console built on the MERN stack.

Small infrastructure and platform teams often coordinate production incidents across chat threads, ad-hoc spreadsheets, and stale wiki docs because full enterprise paging platforms take too long to configure and maintain. OpsPulse keeps the core workflow in one place: declaring incidents with severity-based acknowledgement and resolution deadlines, enforcing lifecycle state transitions, recording chronological triage timelines, and linking remediation runbooks with ordered CLI checklists.

---

## Features

### Authentication & Session Hydration
- **JWT Authentication (`/login`, `/register`):** Email/password sign-in and registration (`engineer` or `lead` role) backed by `bcryptjs` password hashing and signed Bearer JWTs persisted in `localStorage` and rehydrated via `GET /api/auth/me`.
- **One-Click Demo Engineer Login:** Dedicated **Demo Engineer Login** action (`POST /api/auth/demo`) that authenticates (or provisions if missing) the seeded `demo@opspulse.dev` engineer account for fast evaluation.
- **Validation & Error Feedback:** Client-side field validation paired with normalized `{ error: { code, message, details? } }` server error banners.

### Operations Command Center (`/dashboard`)
- **Live KPI Metrics:** Active Incidents, SLA Breached / At-Risk counts, overall SLA Compliance %, and Mean Time to Resolution (`AVG MTTR`) computed from `GET /api/analytics/summary`.
- **Operational Breakdowns:** Severity distribution bars (`SEV-1`–`SEV-4`), lifecycle pipeline counts (`open`, `investigating`, `mitigated`, `resolved`), and top affected services.
- **Recent Incident Queue:** Quick-scan table with `SeverityBadge`, `StatusBadge`, and live `SlaTimerBadge` countdowns plus manual refresh controls.

### Incident Queue Explorer (`/incidents`)
- **Multi-Faceted Filtering & Sorting:** Debounced text search (`q` across key, title, description, and service), status filter (including an `active` shortcut for `open`, `investigating`, and `mitigated`), severity filter (`SEV-1`–`SEV-4`), SLA state filter (`on_track`, `at_risk`, `breached`, `met`, `breached_resolved`), exact service filter, and multi-field sort (`-createdAt`, `-updatedAt`, `resolveDueAt`, `ackDueAt`, `severity`).
- **Pagination & Reset:** Server-backed pagination (15 incidents per page) and one-click filter reset.
- **Declare Incident Modal (`IncidentFormModal`):** Create incidents with validation matching backend Zod schemas, optional responder assignment (`GET /api/auth/users`), and optional runbook linking.

### Incident War Room (`/incidents/:id`)
- **Lifecycle State Machine:** Enforces `ALLOWED_TRANSITIONS` across `open`, `investigating`, `mitigated`, and `resolved`, automatically stamping `acknowledgedAt`, `mitigatedAt`, `resolvedAt`, and resetting `resolvedAt` when reopening a resolved incident.
- **Resolution Summary:** Prompts for an optional `resolutionSummary` (up to 3,000 characters) when resolving an incident and renders it alongside the incident description.
- **Triage Controls & Linked Runbook Preview:** Sidebar selectors to update assignee, severity (automatically recalculating SLA target windows from `createdAt`), and linked runbook, alongside a preview of the linked runbook's ordered remediation steps and a link to the full playbook.
- **Timeline Audit Feed (`TimelineFeed`):** Chronological activity stream (`created`, `status_changed`, `severity_changed`, `assigned`, `runbook_linked`, `note_added`) with actor initials, relative/absolute timestamps, and an inline **Add Triage Note** form (`Ctrl+Enter` shortcut supported).
- **Edit & Delete:** Full incident editing (`IncidentFormModal`) and confirmed deletion (`ConfirmDialog`) that cascades cleanup to `IncidentEvent` records.

### Runbook Library & Playbook Viewer (`/runbooks`, `/runbooks/:id`)
- **Filterable Runbook Catalog:** Card grid with debounced search (`q` across title, summary, service, and tags), exact `service` and `tag` filters, `severityScope` selector, and pagination (12 per page).
- **Dynamic Checklist Editor (`RunbookFormModal`):** Create or edit playbooks with comma-separated tag parsing/deduplication and an ordered CLI checklist editor supporting Add Step, Remove Step, and Move Up / Move Down reordering.
- **Interactive Session Checklist (`/runbooks/:id`):** Renders steps sorted by `stepOrder` with local browser-tab progress checkboxes (`X / N steps checked` bar + Reset) and one-click clipboard copy (`Copy` -> `Copied`) for every CLI command.
- **XSS-Safe Markdown Playbook Guide:** Dependency-free block/inline parser (`SafeMarkdownGuide`) rendering headings (`#`, `##`, `###`), bullet lists, fenced code blocks, inline code, bold text, and paragraphs using React elements only (no `dangerouslySetInnerHTML`).
- **Cross-Referenced Incidents & Safe Deletion:** Displays `linkedIncidents` referencing the playbook with live SLA badges and direct links to `/incidents/:id`, plus confirmed deletion (`ConfirmDialog`) that unlinks `linkedRunbook` on affected incidents.

---

## Technologies Used

- **Frontend:** React 19, Vite 7 (`@vitejs/plugin-react`), Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7 (`react-router-dom`), `lucide-react`
- **Backend:** Node.js (ESM), Express 4, Mongoose 8, Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `morgan`, `dotenv`
- **Database:** MongoDB (`opspulse` for development and seeding, `opspulse_test` for isolated integration tests)
- **Testing & Build:** Vitest, Supertest, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`

---

## Application Architecture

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

### Repository Structure

```text
Frigga_Assignment/
├── .gitignore
├── package.json                           # Root scripts (install:all, dev, seed, test, build)
├── README.md
├── docs/
│   └── screenshots/                       # Verified UI screenshots referenced below
│       ├── login.png
│       ├── dashboard.png
│       ├── incidents-queue.png
│       ├── incident-detail.png
│       ├── runbooks-library.png
│       └── runbook-detail.png
├── client/
│   ├── index.html                         # Light neutral studio shell + inline SVG pulse favicon
│   ├── package.json
│   ├── vite.config.js                     # Dev proxy (/api -> http://localhost:5000) & Vitest jsdom config
│   └── src/
│       ├── App.jsx                        # Protected & public route definitions
│       ├── index.css
│       ├── main.jsx
│       ├── api/                           # Fetch client & domain wrappers (auth, incidents, runbooks, analytics)
│       ├── components/                    # Layout, ProtectedRoute, MetricCard, Badges, SlaTimerBadge,
│       │                                  # ConfirmDialog, IncidentFormModal, RunbookFormModal, TimelineFeed, EmptyState
│       ├── context/AuthContext.jsx        # JWT persistence & session hydration via /api/auth/me
│       ├── pages/                         # Login, Register, Dashboard, Incidents, IncidentDetail, Runbooks, RunbookDetail, NotFound
│       ├── tests/                         # 7 Vitest + React Testing Library suites (26 tests)
│       └── utils/                         # Client SLA evaluation mirror & relative time/MTTR formatters
└── server/
    ├── .env.example                       # Environment template (copy locally to server/.env)
    ├── package.json
    ├── vitest.config.js                   # Node Vitest config (15s timeout)
    └── src/
        ├── app.js                         # Express app factory (createApp)
        ├── server.js                      # HTTP entrypoint & MongoDB connection bootstrap
        ├── config/                        # Env loader & Mongoose connect/disconnect helpers
        ├── controllers/                   # auth, incident, runbook, analytics route handlers
        ├── middleware/                    # Bearer JWT guard, Zod validator, 404 & error normalizer
        ├── models/                        # User, Incident, IncidentEvent, Runbook schemas & indexes
        ├── routes/                        # /api/auth, /api/incidents, /api/runbooks, /api/analytics
        ├── seed/seedData.js               # Idempotent MongoDB seed runner
        ├── services/slaService.js         # Pure SLA windows, transition matrix, evaluateSla()
        ├── tests/                         # 5 Vitest suites (51 unit + Supertest/MongoDB integration tests)
        ├── utils/                         # ApiError, asyncHandler, JWT sign/verify helpers
        └── validators/                    # Zod schemas for auth, incidents, and runbooks
```

### SLA Policy & Lifecycle Rules

Implemented symmetrically in [slaService.js](server/src/services/slaService.js) and [sla.js](client/src/utils/sla.js):

| Severity | Ack Window | Resolve Window | `at_risk` Threshold |
| :--- | :--- | :--- | :--- |
| **SEV-1** | 15 minutes | 120 minutes (2h) | <= 25% of active window remaining |
| **SEV-2** | 30 minutes | 240 minutes (4h) | <= 25% of active window remaining |
| **SEV-3** | 120 minutes (2h) | 1440 minutes (24h) | <= 25% of active window remaining |
| **SEV-4** | 480 minutes (8h) | 4320 minutes (72h) | <= 25% of active window remaining |

- **Evaluated SLA States:** `on_track`, `at_risk`, `breached`, `met`, `breached_resolved`.
- **Active Target Switching:** Unacknowledged `open` incidents evaluate against `ackDueAt` (`activeTarget: 'ack'`). Once acknowledged or moved past `open`, live evaluation switches to `resolveDueAt` (`activeTarget: 'resolve'`), while preserving `ackBreached` for audit history. Resolved incidents lock to `met` or `breached_resolved` (`activeTarget: 'completed'`) and report `mttrMinutes`.
- **Allowed Status Transitions:**
  - `open` -> `investigating`, `mitigated`, `resolved`
  - `investigating` -> `open`, `mitigated`, `resolved`
  - `mitigated` -> `investigating`, `resolved`
  - `resolved` -> `investigating`

### REST API Reference

Protected routes require `Authorization: Bearer <jwt>`. Errors share the normalized payload `{ error: { code, message, details? } }`.

| Group | Method & Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public | Returns `{ ok, status, db }` connectivity state |
| **Auth** | `POST /api/auth/register` | Public | Registers `engineer` or `lead` user, hashes password with `bcryptjs`, returns `{ token, user }` |
| **Auth** | `POST /api/auth/login` | Public | Authenticates email/password credentials, returns `{ token, user }` |
| **Auth** | `POST /api/auth/demo` | Public | Signs in (or creates) `demo@opspulse.dev`, returns `{ token, user }` |
| **Auth** | `GET /api/auth/me` | Bearer | Returns current authenticated `{ user }` |
| **Auth** | `GET /api/auth/users` | Bearer | Lists responder accounts (`name`, `email`, `role`, `createdAt`) |
| **Incidents** | `GET /api/incidents` | Bearer | Paginated list (`page`, `limit`, `sort`) with filters (`status`, `severity`, `service`, `slaStatus`, `q`) and `slaEvaluation` |
| **Incidents** | `POST /api/incidents` | Bearer | Creates incident with sequential `INC-XXX` key, `slaTargets`, and `created` event (plus optional `assigned` / `runbook_linked`) |
| **Incidents** | `GET /api/incidents/:id` | Bearer | Returns `{ incident, events }` with populated users, linked runbook summary, and chronological events |
| **Incidents** | `PATCH /api/incidents/:id` | Bearer | Validates transitions, updates ack/mitigated/resolved timestamps and SLA targets, writes `IncidentEvent` records |
| **Incidents** | `POST /api/incidents/:id/notes` | Bearer | Appends a `note_added` timeline event (`201 { event }`) |
| **Incidents** | `DELETE /api/incidents/:id` | Bearer | Deletes incident and removes associated `IncidentEvent` records |
| **Runbooks** | `GET /api/runbooks` | Bearer | Paginated runbook search (`service`, `severityScope`, `tag`, `q`, `page`, `limit`) |
| **Runbooks** | `POST /api/runbooks` | Bearer | Creates runbook with markdown body and `stepOrder`-sorted CLI `checklist` |
| **Runbooks** | `GET /api/runbooks/:id` | Bearer | Returns `{ runbook, linkedIncidents }` (with live `slaEvaluation` on linked incidents) |
| **Runbooks** | `PATCH /api/runbooks/:id` | Bearer | Updates runbook metadata, markdown guide, tags, or sorted checklist |
| **Runbooks** | `DELETE /api/runbooks/:id` | Bearer | Deletes runbook and clears `linkedRunbook` on referencing incidents |
| **Analytics** | `GET /api/analytics/summary` | Bearer | Returns `{ totals, slaComplianceRate, avgMttrMinutes, bySeverity, byStatus, topServices }` |

---

## Setup, Seeding, Running & Testing

### Prerequisites
- **Node.js** `v20+` (verified on Node v22 + npm 11)
- **MongoDB Community Server** running locally on `mongodb://127.0.0.1:27017`

### 1. Install Dependencies

```powershell
npm run install:all
```

### 2. Configure Environment (`server/.env`)

Copy [server/.env.example](server/.env.example) to `server/.env` (`server/.env` is ignored by `.gitignore`):

```powershell
Copy-Item server/.env.example server/.env
```

```bash
cp server/.env.example server/.env
```

Default `server/.env.example` values:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/opspulse
JWT_SECRET=opspulse_dev_secret_change_in_prod
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

### 3. Seed MongoDB

Idempotently seeds 2 responders, 4 cloud runbooks, 8 incidents (`INC-101`–`INC-108`) spanning `SEV-1`–`SEV-4` and all SLA states, plus chronological timeline events:

```powershell
npm run seed
```

Seeded accounts:
- **Demo Engineer (also bound to the 1-click Login button):** `demo@opspulse.dev` / `DemoPass123!` (`role: engineer`)
- **On-Call Lead:** `oncall@opspulse.dev` / `OncallPass123!` (`role: lead`)

### 4. Run the Development Stack

Starts the Express API on `http://localhost:5000` and the Vite React client on `http://localhost:5173` (with `/api` proxied to `:5000`):

```powershell
npm run dev
```

Or run each workspace separately:

```powershell
npm run dev:server
npm run dev:client
```

### 5. Run Tests & Production Build

- **Backend unit & integration tests** (`5 files / 51 tests` across `slaService.test.js`, `errorMiddleware.test.js`, `auth.integration.test.js`, `incidents.integration.test.js`, and `runbooks.integration.test.js`; integration suites use `mongodb://127.0.0.1:27017/opspulse_test`):

  ```powershell
  npm --prefix server test
  ```

  To run only the DB-free backend unit tests (`2 files / 26 tests`) without MongoDB:

  ```powershell
  npx --prefix server vitest run src/tests/slaService.test.js src/tests/errorMiddleware.test.js
  ```

- **Frontend unit & component tests** (`7 files / 26 tests` in `jsdom` via Vitest + React Testing Library):

  ```powershell
  npm --prefix client test
  ```

- **Frontend production build:**

  ```powershell
  npm --prefix client run build
  ```

---

## Screenshots

### Sign-In & Evaluation Access (`/login`)
Clean light-studio login with email/password validation and one-click Demo Engineer Login.

![OpsPulse Login Screen](docs/screenshots/login.png)

### Operations Command Center (`/dashboard`)
Live KPI cards, severity distribution, lifecycle pipeline counts, and top affected services.

![Operations Command Center Dashboard](docs/screenshots/dashboard.png)

### Incident Queue Explorer (`/incidents`)
Filterable and sortable incident queue with live SLA countdown badges, severity/status pills, and pagination.

![Incident Queue Explorer](docs/screenshots/incidents-queue.png)

### Incident War Room (`/incidents/:id`)
Lifecycle transition controls, assignee/severity/runbook triage sidebar, linked playbook preview, and chronological timeline with triage notes.

![Incident War Room Detail](docs/screenshots/incident-detail.png)

### Runbook Library (`/runbooks`)
Searchable playbook grid filtered by service, severity scope, and tag.

![Runbook Library](docs/screenshots/runbooks-library.png)

### Runbook Viewer & Remediation Checklist (`/runbooks/:id`)
Interactive session checklist with CLI copy actions, safe Markdown playbook guide, and cross-referenced incidents.

![Runbook Viewer Detail](docs/screenshots/runbook-detail.png)

---

## Known Limitations & Trade-Offs

- **Post-fetch `slaStatus` filtering in `listIncidents`:** Because `slaStatus` (`on_track`, `at_risk`, `breached`, `met`, `breached_resolved`) is evaluated relative to the current clock (`now`) and acknowledgement state, `GET /api/incidents` applies MongoDB predicates (`status`, `severity`, `service`, `q`) first, then enriches and filters by `slaStatus` in Node before slicing `page`/`limit`. This keeps all SLA threshold rules in one pure module (`slaService.js`) instead of duplicating date math in MongoDB aggregation stages, at the cost of reading matching rows into memory when `slaStatus` is active.
- **Session-local runbook checklist checkboxes:** Toggling checklist steps on `/runbooks/:id` stores progress in React state for the active browser tab only rather than persisting per-incident execution records in MongoDB. This avoids multi-user state collisions on shared playbooks, though reloading the page clears checked steps.
- **Manual refresh instead of WebSockets or SSE:** Pages load state on navigation, after mutations, and via explicit Refresh buttons (while `SlaTimerBadge` ticks countdown labels locally every 30s when `live` is enabled). Skipping push channels keeps the backend stateless and straightforward to run locally, though concurrent responders do not receive live updates from another user's session automatically.
- **Local development auth & seed defaults:** `server/src/config/env.js` includes fallback development defaults when environment variables are absent, and `POST /api/auth/demo` auto-provisions `demo@opspulse.dev` (`DemoPass123!`) if missing. Production deployments must override `JWT_SECRET` and remove or guard the demo sign-in route.

---

## AI Development Experience — CodeZero (`frigga.code0`)

AI assistance accounted for roughly **25%** of the workflow via targeted **CodeZero (`frigga.code0`)** review checkpoints, paired with **75%** manual architecture design, implementation, debugging, and independent test/browser verification.

| Checkpoint | Phase | Scope & Outcome | Status |
| :--- | :--- | :--- | :--- |
| **Checkpoint 1** | **Day 1** | CodeZero traced `server/src/services/slaService.js` into `server/src/controllers/analyticsController.js` and audited `server/src/middleware/errorMiddleware.js`, adding `VersionError` (`409 CONFLICT`) and `entity.too.large` (`413 PAYLOAD_TOO_LARGE`) error normalization branches. | Completed |
| **Checkpoint 2** | **Day 1** | CodeZero audited the Mongoose schemas (`Incident`, `IncidentEvent`, `Runbook`, `User`) and added indexes on `IncidentEvent.actor` and `Incident` (`updatedAt: -1`, SLA due-date targets), followed by manual index splitting and DB-free unit tests. | Completed |
| **Checkpoint 3** | **Day 2** | CodeZero review of the Day-2 React views (`IncidentsPage`, `IncidentDetailPage`, `RunbooksPage`, `RunbookDetailPage`, modals, and `TimelineFeed`). | Pending VS Code verification |
| **Checkpoint 4** | **Day 2** | CodeZero regression test check and Visual Git Client diff inspection prior to final release tagging. | Pending VS Code verification |

### Day-1 Checkpoints 1 & 2 Verification Notes

- **Confirmed intentional SLA evaluation semantics:** Verified that `evaluateSla()` in `server/src/services/slaService.js` returning `ackBreached: true` alongside `activeTarget: 'resolve'` (`on_track` or `at_risk`) is intentional: once a late-acknowledged incident enters `investigating` or `mitigated`, `ackBreached` stays `true` for audit tracking while live countdowns evaluate `resolveDueAt`.
- **Tightened index coverage to match `SORT_FIELD_MAP`:** Cross-checking `SORT_FIELD_MAP` in `server/src/controllers/incidentController.js` showed that a compound `{ 'slaTargets.ackDueAt': 1, 'slaTargets.resolveDueAt': 1 }` index would not serve standalone `resolveDueAt` sorts (`sort=resolveDueAt` / `-resolveDueAt`). Replaced it with standalone indexes (`slaTargets.ackDueAt: 1`, `slaTargets.resolveDueAt: 1`, `createdAt: -1`, `updatedAt: -1`) in `server/src/models/Incident.js`.
- **Fixed test runner invocation & added error middleware unit tests:** Diagnosed why running `npx vitest run` at the workspace root failed client JSX tests (root lacks the `jsdom` environment, `@vitejs/plugin-react`, and `setupFiles` configuration from `client/vite.config.js`), and added standalone unit tests in `server/src/tests/errorMiddleware.test.js` covering `VersionError`, `entity.too.large` (`limit`, `length` fallback, and omitted), `entity.parse.failed`, `CastError`, and duplicate key `11000`.
