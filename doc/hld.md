# Keel — high-level design (HLD)

Organizational view: **platform super-admin** → **companies (tenants)** → **recruiters**. Everyone at a company shares one candidate database (`companyId`). There is no credit ledger.

> **Current repo scope:** Seeded super-admin (Rina), one company (`Northwind Staffing`, id `northwind`), and one recruiter (Dev). Super-admin UI can create more companies and recruiters.

---

## Hierarchy

```mermaid
flowchart TB
  SA[super_admin]
  SA --> CO1[Company A]
  SA --> CO2[Company B]
  subgraph TenantA["Company A"]
    DB_A[(candidates · captures)]
    REC_A[Recruiters]
  end
  CO1 --> TenantA
  CO2 --> REC_B[Recruiters + DB_B]
```

---

## Roles

| Role | Scope |
|------|--------|
| **super_admin** | All companies: create/block companies, manage recruiters, webhooks, block candidates |
| **recruiter** | One `companyId`: shared desk, candidates, Eva, extension token |

---

## Blocking

| Entity | Effect |
|--------|--------|
| Company `blocked` | All recruiters under that company cannot sign in or capture; `users.blocked` set in bulk |
| Recruiter `blocked` | That user cannot sign in or capture |
| Candidate `blocked` | Hidden from recruiter lists; saves matching that person return **403 blocked** (`blockedIdentities` keeps email/phone blocked before insert) |

---

## Capture flow (no credits)

```mermaid
flowchart TD
  SAVE[Save] --> AUTH{User + company active?}
  AUTH -->|no| BLOCK_U[blocked]
  AUTH -->|yes| DEDUP[findDuplicate]
  DEDUP -->|match + blocked identity| BLOCK_C[blocked]
  DEDUP -->|match| MERGE[duplicate — merge fields]
  DEDUP -->|new| ID{blockedIdentities?}
  ID -->|yes| BLOCK_C
  ID -->|no| INSERT[saved]
```

---

## Authentication

- **Web:** HTTP-only session cookie → `users.id`
- **Extension:** `Authorization: Bearer apiToken` → same user resolution
- Super-admin login → `/admin`; recruiter → `/desk`

---

## Demo identities (seed)

| Person | Role | Email |
|--------|------|-------|
| Rina Kapoor | **super_admin** | `rina@northwind.example` |
| Dev Shah | **recruiter** (Northwind) | `dev@northwind.example` |

---

## Related docs

- Operational capture pipeline: [flow.md](./flow.md)
- Product phases: [plan.md](../plan.md)