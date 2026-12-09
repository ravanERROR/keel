# Recruiting intelligence platform

A staffing tool in the same category as CrintellTech: capture candidate profiles from the browser, block duplicates before they cost a credit, then match and call them later. Phase 1 is the product we ship in this repo. Phases 2–4 are the roadmap and stay out of the first implementation.

We will not copy CrintellTech’s extension, branding, or private APIs, and we will not ship scrapers that bypass job-board logins. Capture is user-confirmed. The first job board is a sample board we host so the flow is real and testable. Extractors for public boards are added later as separate, review-before-save modules, following the pattern in [jlog](https://github.com/brgv-code/jlog) and [jobListDashboard](https://github.com/chrislim0067/jobListDashboard).

## Target architecture

```mermaid
flowchart LR
  subgraph browser [Recruiter browser]
    Board[Sample board or later real boards]
    Ext[Chrome extension MV3]
    Board --> Ext
  end
  subgraph app [Next.js app]
    API[Capture and dedup API]
    UI[Dashboard]
    DB[(MongoDB)]
    API --> DB
    UI --> DB
  end
  Ext -->|"POST capture"| API
  UI --> API
```

## Runs on this machine

Phase 1 is local only. Nothing is deployed to a cloud host, and there is no hosted database.

- The Next.js app listens on `http://127.0.0.1:4187`.
- MongoDB stores application data in the `keel` database. Configure `MONGODB_URI` in `.env.local`.
- The Chrome extension is loaded unpacked and talks only to that local URL.
- Login is a demo password checked in the local database. There is no auth provider.
- One demo company and a local credit ledger.

Stack: Next.js, TypeScript, Tailwind, shadcn/ui, MongoDB, Chrome Manifest V3 extension in the same repo. No telephony in this phase.

Product name for the local build: **Keel**. It is an original demo, not a copy of CrintellTech.

## Reference projects

| Piece | Study | Use it for |
| --- | --- | --- |
| Extension capture | [brgv-code/jlog](https://github.com/brgv-code/jlog) | MV3 auto-detect, confirm, then POST |
| Per-board extractors | [chrislim0067/jobListDashboard](https://github.com/chrislim0067/jobListDashboard) | One extractor file per site, field provenance |
| Staffing ATS stand-in | [opencats/OpenCATS](https://github.com/opencats/OpenCATS) | Jobs, candidates, submissions shape |
| Modern ATS + dedup merge | [adamperlis/openats](https://github.com/adamperlis/openats) | Duplicate merge, public API, webhooks |
| Matching pipeline | [confused-ai/candisift](https://github.com/confused-ai/candisift) | Parse, hard filters, then score |
| Fuzzy dedup (Phase 2) | [dedupeio/dedupe](https://github.com/dedupeio/dedupe) | Name, email, and phone record linkage |
| Voice (Phase 4) | [pipecat-ai/pipecat](https://github.com/pipecat-ai/pipecat) or [livekit/agents](https://github.com/livekit/agents) | Screening calls; write the result back on the candidate |

Prefer MIT, Apache-2.0, BSD, or MPL if we vendor code. AGPL and GPL projects are references only unless we decide to publish server changes.

## Phase 1 — Assist MVP (build now)

Recruiter flow:

1. Sign in to the web app.
2. Install the unpacked extension and paste an API token from Settings.
3. Open a profile on the in-app sample board (two seeded candidates, one of them already in the database).
4. Extension shows name, email, phone, title, and source. Recruiter confirms Save.
5. API normalizes email and phone, checks duplicates, then either inserts the candidate or returns "already in your database" with the existing record.
6. Company dashboard shows harvested count, duplicates blocked, and team activity (no credit ledger).

Dedup rules for v1, in order: exact email, exact normalized phone, then same normalized full name plus same source profile URL. Fuzzy name matching and ML record linkage wait for Phase 2.

### Layout

- `app/` — dashboard, candidates, settings, sample board
- `app/api/captures/route.ts` — create capture, run dedup
- `app/api/candidates/route.ts` — list and notes
- `lib/dedup.ts` — email, phone, name+url checks
- `lib/db.ts` — MongoDB connection, indexes, and seed data: users, candidates, captures, credits
- `extension/` — MV3 popup, content script for the sample board only
- `README.md` — what it is, how to run the app, how to load the extension

UI states to cover: empty candidate list, duplicate alert, save success, invalid token, sample board with no extension installed.

### Done when

A recruiter can sign in on `http://127.0.0.1:4187`, load the extension, capture a new profile from the sample board, get blocked on the duplicate profile, and see both outcomes on the dashboard. README explains the local run. No cloud deploy.

## Phase 2 — Team and ATS export

Shipped in this repo:

- Roles: Rina is admin, Dev is recruiter. Both share the Northwind candidate database.
- Each recruiter has a credit ledger and an alert when the balance is at or under a threshold.
- A note on save is written onto the candidate. A duplicate appends the note and does not spend a credit.
- `extension/extractors.js` has one extractor for the sample board and one for Harbor. The panel is editable, and nothing is posted until Save.
- Candidates download as CSV. An admin can deliver the same list to the local inbox with an HMAC-SHA256 signature. That inbox is not JobDiva or Bullhorn.
- Fuzzy dedup treats a one-character first-name difference with the same surname as the same person. The Python `dedupe` library is not a dependency.

## Phase 3 — Eva

Shipped in this repo:

- `/desk/eva` ranks the shared Northwind list against a job.
- Must-have skills and a conflicting location are hard filters. Score is skill overlap, title overlap, then location.
- The explanation is written on the desk. If `EVA_API_KEY` is set, Eva asks that model for one sentence on the top match and keeps the numeric score local when the call fails.
- Eva does not email candidates.

## Phase 4 — VoiceAI

Outbound screening calls are a separate service. Reference Pipecat plus a telephony provider, or LiveKit Agents. The only contract with this app: write transcript, disposition, and a short summary back onto the candidate. Do not start this until Assist dedup and the candidate record are stable.

## What we explicitly skip

- Cloning CrintellTech UI copy, logos, or customer lists.
- A Chrome Web Store listing in Phase 1 (load unpacked).
- Public unauthenticated APIs.
- Auto-viewing paid resumes or defeating credit walls on Dice, Monster, LinkedIn, Naukri, or similar.

## Build order

1. Scaffold Next.js, Tailwind, shadcn, MongoDB, demo login, and README.
2. Candidate schema, credit ledger, and capture API with email, phone, and name dedup.
3. Dashboard, candidate list, notes, settings token, and empty, duplicate, and error states.
4. In-app sample job board with one new profile and one known duplicate.
5. MV3 extension that reads the sample profile, lets the recruiter confirm, and posts to the API.
