# Keel

Keel is a staffing desk with a **platform super-admin**, **companies**, and **recruiters**. Each company has one shared candidate database. Recruiters save profiles from the browser or sample board; duplicates merge notes instead of creating a second record.

## Quick start

```bash
npm install
npm run dev
```

MongoDB is configured through `MONGODB_URI` in `.env.local`. The app uses the `keel` database and seeds demo users on first connect.

| Role | Email | Password | After login |
|------|-------|----------|-------------|
| Super admin | `rina@northwind.example` | `keel-demo` | `/admin` — companies, recruiters, webhooks, blocking |
| Recruiter | `dev@northwind.example` | `keel-demo` | `/desk` — shared Northwind candidate list |

## Recruiter flow

1. Sign in and open **Desk** for company-wide stats and recent captures.
2. Copy your extension token under **Settings** for Keel Assist.
3. Save from the sample board or extension. New profiles are stored; duplicates update the existing row.
4. Export CSV from **Candidates**; use **Eva** to rank the pool.

## Super-admin flow

1. Create companies and recruiters under **/admin**.
2. Configure webhook delivery per company.
3. Block a company (all its recruiters are blocked), block individual recruiters, or block candidates (saves for that person are rejected).

## Scripts

- `clear-candidates.bat` — removes candidates, captures, and webhook delivery logs; keeps users and companies.