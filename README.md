# Notification Center

An accessible, full-stack sample project by **Venkata Lakshmi Kothapalli** (Full Stack Developer) — an insurance notification inbox with read/unread state, per-category delivery preferences, quiet hours, digests, and a delivery-decision engine. **Fictional sample data only**: no real customers, policies, or proprietary data.

![Architecture diagram](docs/architecture.svg)

## Features
- 18 fictional alerts across 6 categories (Billing, Claims, Policy, Benefits, Security, Appointments) and 4 priorities (Low, Normal, High, Urgent)
- Inbox with **read/unread state**, mark read/unread, mark-all-read (global or per category), archive/unarchive (archiving implies read, so the unread badge stays honest), and live unread counts overall and per category
- Filters for category, status (Inbox/Unread/Read/Archived), priority, and keyword search; sorting by newest, oldest, or priority
- **Per-category preferences**: delivery channels (in-app, email, text message, push) and frequency (instant, daily digest, weekly digest, off), plus global **quiet hours** that can wrap past midnight (default 22:00–07:00)
- **Delivery-decision engine**: every incoming alert is evaluated in a fixed order — category off → enabled channels → quiet hours → digest → deliver now — and returns the decision (`deliver-now`, `held-quiet-hours`, `digest`, `suppressed`) with a human-readable reason. Urgent alerts bypass quiet hours; urgent Security alerts still appear in-app even if the category is off; High/Urgent alerts skip the digest
- Simulate an incoming alert at any time of day and see exactly why it would (or would not) be delivered; digest preview groups unread items waiting for the next daily/weekly digest
- Accessible UI (WCAG): labelled filters, unread/read/archived shown as text (never color-only), live-region summary and delivery decision, descriptive button labels, visible focus

## Tech stack
React.js, TypeScript, Redux (Redux Toolkit slice + async thunks), JavaScript (ES6+), HTML5, CSS3, Node.js (built-in `http` REST API), REST APIs, WCAG accessibility. Tests use Node's built-in test runner; the same logic is structured for Jest / React Testing Library in a larger app.

## Architecture / flowchart
```mermaid
flowchart LR
  A[Inbox UI<br/>React + Redux] -->|GET /api/notifications| B[REST API<br/>Node.js]
  B --> C{Delivery engine}
  C -->|category off / no channel| D[Suppressed + reason]
  C -->|quiet hours, non-urgent| E[Held until quiet end]
  C -->|digest frequency, Low/Normal| F[Daily / weekly digest]
  C -->|otherwise| G[Deliver now<br/>enabled channels]
  G --> H[Unread badge + counts<br/>from one shared core]
  E --> H
  F --> I[Digest preview]
```

## Run it (zero install)
```bash
node server/server.js
# open http://localhost:3010
```
The Node server serves a demo page (`public/index.html`) plus the API, so it runs with no dependencies. The React/TypeScript + Redux source for the same inbox lives in `src/` (`App.tsx`, `components/NotificationCenter.tsx`, `store/notificationsSlice.ts`, `types.ts`).

Try it: filter to Unread and mark a few read; archive one and watch the badge; in the simulator send a Normal Billing alert at 23:15 (held by quiet hours), then resend as Urgent (delivered immediately); send a Low Benefits alert at noon (weekly digest).

## API
- `GET /api/meta` — categories, priorities, channels, frequencies, statuses, sorts, counts
- `GET /api/notifications?category=Billing&status=unread&priority=High&q=premium&sort=priority` — filtered inbox → `200 { total, counts, results }` or `422 { ok: false, errors }`
- `POST /api/notifications/:id/read` `{ "read": true }` — mark read/unread
- `POST /api/notifications/read-all` `{ "category": "Billing" }` — mark all read (category optional)
- `POST /api/notifications/:id/archive` `{ "archived": true }` — archive/unarchive
- `GET /api/preferences` · `PUT /api/preferences` — read/update channel, frequency and quiet-hours preferences (validated, `422` with per-field errors)
- `POST /api/simulate` `{ category, priority, title, body, time }` — run the delivery engine on a sample alert; stored unless suppressed
- `GET /api/digest` — unread items grouped for the next digest
- `GET /api/health` — `{ status: "ok", sampleDataOnly: true }`

## Tests
```bash
npm test   # node --test tests/notifications.test.js
```
15 tests cover the seed inbox and unread counts, combined filters, priority/oldest sorting, per-field validation, mark read/unread and mark-all-read, archive-implies-read, quiet hours wrapping past midnight, and every delivery branch: instant channels, quiet-hours hold vs. urgent bypass, digest deferral vs. High priority, category-off suppression vs. the urgent-security safety override, no-channel suppression, preference validation/merging, simulation storage, and digest grouping.

## What this demonstrates
A single shared core (`lib/notifications.js`) used by the API and tests, so inbox counts, preferences and delivery decisions can never disagree; an explainable rules engine where rule order is the design (opt-out before channels before quiet hours before digest); Redux state so the badge, list and settings share one source of truth; and accessible inbox UX — the core patterns behind notification centers in insurance and finance portals.
