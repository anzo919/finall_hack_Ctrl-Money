# Tamweel+ — Technical overview

## What the app does

Five kinds of account share one platform:

| Account | What it does here |
|---|---|
| **Borrower** | Builds a trust profile: ID, Kashy wallet, bank report, AI-read documents, garant, group. Then applies for credit. |
| **Garant** | Validated person who accepts or declines guarantee requests within a capacity. |
| **Guarantee Group** | Borrowers who pool their scores. It is not an account: a group belongs to its coordinator and has members. |
| **Organisation** | Donates to the regional monthly pool and runs its allocation. |
| **Lender agent** | Works for one institution (Enda, Taysir, Advans). Reviews files, approves or rejects, disburses. |

## Stack

- **Backend:** Django 5.2 + DRF + SimpleJWT. The JWT claims carry `role` and `name`.
- **Database:** SQLite (`backend/db.sqlite3`), with a 20 s lock timeout.
- **Background work:** daemon threads tracked in a `Job` table. There's no Redis or Celery.
- **AI:** Google Gemini through `common/ai.py`, with a primary and a fallback model. A deterministic offline extractor takes over when no key is set.
- **Frontend:** React 19 + Vite 8 + Tailwind 4 (`@theme` tokens in `src/index.css`), react-router 7, axios, lucide icons.

## Backend layout (`backend/`)

| App | Holds |
|---|---|
| `core` | settings, root URLs |
| `common` | `Job` + runner, `AuditEvent`, AI client, throttles, role permissions, `seed_demo` |
| `accounts` | `User` (role, phone, CIN, region, activity, institution), register, login, me, lookup by phone |
| `profiles` | `BorrowerProfile` (identity, Kashy, bank, activity map, project); `ProfileFact` |
| `documents` | `AnalysisBatch`, `Document`, the extractors, the `ANALYZE_DOCS` job |
| `scoring` | `engine.py` (pure), `services.py` (gathers inputs, recomputes), `ScoreSnapshot` |
| `guarantees` | `GarantProfile`, `GarantDocument`, `GuaranteeRequest`, `GuaranteeGroup`, `GroupMembership` |
| `credit` | `Institution` (with its own score weights), `Offer`, `CreditRequest`, `Installment` |
| `solidarity` | `Pool` (one per region and month), `Donation`, `PoolAllocation` |
| `integrations` | `kashy_client.py`, `bank_client.py`, both mocks behind a stable interface |

Users log in with their phone number. Django's `username` holds the phone, so the token endpoint takes `{username: phone, password}`.

## The trust score

`scoring/engine.compute(inputs, weights)` returns:

- `score` (0–100) and `level`
- `completion`
- `sources[]` (points per source)
- `axes[]` (for the radar)
- `next_steps[]` (each with `done`, `points` and an `id` that the frontend maps to a route)
- `strengths[]`

Default weights (`scoring.models.DEFAULT_WEIGHTS`):

| Source | Weight | Input |
|---|---|---|
| Kashy wallet | 25 | Volume, regularity and bills paid, from `kashy_client.activity_summary` |
| Bank verification | 15 | Report from the `BANK_VERIFY` job |
| AI document analysis | 20 | **Confirmed** facts only, plus the number of documents |
| Profile completeness | 10 | Identity, activity, region, project |
| Social trust | 20 | An accepted garant, plus group membership (full points from 3 active members, partial from 2) |
| Repayment | 10 | Installments paid on time |

An institution can override any weight in `Institution.weights`. A lender's view of a file is scored with that institution's weights. `scoring.services.recompute(user)` saves a `ScoreSnapshot` after any change: a confirmed fact, a verified bank, an accepted guarantee, joining a group, or a repayment. The dashboard compares the latest snapshot with the previous one.

The LLM never sets the score.

## AI document analysis

1. `POST /api/documents/batches/` (multipart `files[]` + optional `voice`) creates an `AnalysisBatch` and an `ANALYZE_DOCS` job.
2. The handler (`documents/handlers.py`) runs either `gemini_extract` or `offline_extract`. It reports progress at 15, 40 and 75 %. Then it:
   1. classifies each document,
   2. extracts amounts, dates, suppliers and customers,
   3. transcribes the voice note,
   4. builds the activity map (`{center, branches[]}`),
   5. writes `ProfileFact`s with status `proposed`.
3. The frontend polls `…/status/` (`useJobPoll`) and then shows the facts. The borrower confirms, corrects or rejects each one. Only confirmed facts feed the score and the lender file.

## Jobs

`common/jobs.py`:

- `@job_handler(kind)` registers a function.
- `create_job` supersedes any active job for the same subject.
- `enqueue` starts a daemon thread after the transaction commits.
- Failed jobs can be retried up to 3 times.
- `set_progress` updates the progress shown to the user.

With `JOBS_ASYNC=False` (used in tests), jobs run inline.

## Credit flow

```
SUBMITTED ─(agent opens file)→ EVALUATING ─→ APPROVED ─→ DISBURSED
                                   └──────→ REJECTED
```

- The borrower must give consent. On submission, `credit.services.build_file` freezes the file into `file_snapshot`: score with the institution's weights, facts, activity map, documents, garant, group, Kashy summary and bank report.
- A guarantee or group added later strengthens the next request, not this one.
- `disburse` credits the Kashy wallet (mocked) and creates the installment schedule.
- `repay` debits Kashy, marks the next installment paid and recomputes the score.

Social requests (`social=True`, at most 10 000 TND) have no institution and wait for the pool.

## Solidarity pool

There is one `Pool` per region and month. Donations come from organisations or any logged-in user. `solidarity.services.allocate` ranks the pending social requests in the region by:

```
priority = 0.40 × urgency + 0.35 × local impact + 0.25 × trust score
```

It then walks that list in order and funds each request whose full amount the remaining balance covers. A request that doesn't fit is skipped, so a smaller one further down can still be funded. Skipped requests wait for next month. Funded requests are disbursed straight to Kashy with `funding_source='pool'`.

## API

All routes are under `/api/`. Every route except register, login and health needs a Bearer token.

| Area | Routes |
|---|---|
| Auth | `auth/register/`, `auth/token/`, `auth/token/refresh/`, `me/`, `users/lookup/?phone=` |
| Profile | `profile/`; `profile/identity/`; `profile/kashy/connect/`; `profile/bank/verify/` (POST to start, GET for status); `profile/facts/`; `profile/facts/<id>/<confirm\|reject>/`; `profile/facts/all/<confirm\|reject>/` |
| Documents | `documents/`, `documents/batches/`, `documents/batches/<id>/`, `…/status/`, `…/retry/` |
| Score | `score/` (with `history` and `previous`) |
| Garant | `garant/profile/`, `garant/documents/`, `garant/submit/`, `garant/requests/`, `garant/requests/<id>/<accept\|decline>/` |
| Guarantees | `guarantees/requests/`, `guarantees/requests/<id>/cancel/` |
| Groups | `groups/mine/`, `groups/<id>/invite/`, `groups/<id>/join/` |
| Credit | `offers/recommended/`, `credit/requests/`, `credit/requests/<id>/`, `credit/requests/<id>/repay/` |
| Lender | `lender/requests/`, `lender/requests/<id>/`, `lender/requests/<id>/<approve\|reject\|disburse>/` |
| Solidarity | `solidarity/pools/current/?region=`, `solidarity/pools/<id>/donate/`, `solidarity/pools/<id>/allocate/` (org only) |

Throttles follow the Optiflows set: `login`, `token_refresh`, `burst_*`, `read_user`, and `heavy` for uploads.

## Frontend layout (`frontend/src/`)

- **`components/`:** the Tamweel+ UI kit, grouped by domain. Everything is exported from `components/index.js`. `/kit` shows the gallery.
- **`lib/`:**
  - `api.js`: axios with a Bearer token, one shared refresh promise and a forced logout
  - `authSession.js`
  - `format.js` (TND, dates, phones)
  - `constants.js`
- **`context/AuthContext.jsx`:** user bootstrap, `login`, `register`, `logout`, and `homeFor(role)`.
- **`hooks/`:** `useApi` (GET + reload) and `useJobPoll`.
- **`pages/`:**
  - `public/`: landing, login with demo accounts, register
  - `borrower/`: dashboard, 4-step onboarding wizard, documents, garants, group, requests
  - `garant/`, `lender/`, `org/`, `shared/Solidarity.jsx`
  - `RoleLayout.jsx`: navigation for each role and the route guards

## Moving beyond the demo

- **Kashy and bank:** replace the inside of `integrations/*_client.py` with the real APIs.
- **Postgres:** change `DATABASES`. The models need no change.
- **Jobs:** the `Job` table and handler registry already match the Optiflows durable runner. Switching to Celery means changing only `enqueue`.
- **Score weights:** agree them with partner IMFs and store them in each `Institution.weights`.
