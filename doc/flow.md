# Keel — operational flow

Keel is a **staffing desk**: recruiters save candidate profiles into **MongoDB** with **duplicate detection** and **company-wide sharing**. Platform super-admin manages tenants and blocking. There are **no per-recruiter credits**.

---

## System map

```mermaid
flowchart LR
  EXT[Keel Assist extension]
  WEB[Next.js app]
  API[POST /api/captures]
  CAP[capture.ts dedup + block checks]
  MONGO[(MongoDB keel)]

  EXT -->|Bearer token| API
  WEB -->|session actions| CAP
  API --> CAP
  CAP --> MONGO
```

---

## Capture API

1. Resolve user from Bearer token; reject if user/company blocked.
2. `parseProfile` → `captureProfile(userId, input)`.
3. Outcomes: `saved`, `duplicate`, or `blocked` (403).
4. Response JSON includes `candidate` on success paths; no ledger fields.

---

## Recruiter desk

| Area | Purpose |
|------|---------|
| **Desk** | Company-wide stats + recent captures from all recruiters |
| **Candidates** | Shared list (`companyId`, not blocked) |
| **Team** | Roster + per-recruiter capture counts |
| **Settings** | Extension token only |
| **Eva** | Rank company pool |

---

## Super-admin (`/admin`)

- List/create companies
- Per company: webhook URL, deliver export, block/unblock company
- Create/block/unblock recruiters
- Block/unblock candidates

---

## Key modules

| Concern | Files |
|---------|--------|
| Auth + blocking | `lib/auth.ts` |
| Capture | `lib/capture.ts`, `lib/dedup.ts` |
| Admin actions | `lib/actions.ts`, `lib/admin.ts` |
| Seed | `lib/db.ts` |