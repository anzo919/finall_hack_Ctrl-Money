# Tamweel+

Before changing product behaviour, APIs or the score, read `docs/TECHNICAL_OVERVIEW.md`.

## Rules

- **Code decides the score.**
  - The trust score comes only from `scoring/engine.py`, a pure function of the inputs gathered in `scoring/services.py`.
  - AI output never sets or adjusts it.
- **AI proposes, the person confirms.**
  - Document analysis writes `ProfileFact`s with status `proposed`.
  - Only facts the borrower confirmed count in the score or appear in a lender file.
  - Keep that gate when you add sources.
- **Ownership on every object.**
  - Borrowers see only their own profile, documents, facts and requests.
  - Lender agents see only requests sent to their own institution.
  - Garants see only requests addressed to them.
  - Check ownership in the queryset, not after the fact.
  - The role permissions live in `common/permissions.py`.
- **Slow work goes through a `Job`.**
  - Anything that calls AI or an outside system runs as a job (`common/jobs.py`).
  - Register it with `@job_handler(kind)` and start it with `create_job` + `enqueue`.
  - The frontend polls the light `…/status/` endpoint.
  - Don't call Gemini inside a request.
- **Integrations stay behind their client.**
  - Kashy and the bank are mocks in `integrations/kashy_client.py` and `integrations/bank_client.py`.
  - Replace the inside of those modules to connect the real services. Callers don't change.
- **A credit file is frozen at submission.** `CreditRequest.file_snapshot` is what the lender decided on. Don't rebuild it from live data.
- **The IMF's internal work never reaches the client.** `credit.views.request_public` is the client's view of a request. Never add the visit, morality or analysis notes, the agent's opinion, the committee minutes or agent names to it. The client sees the visit date, the message written for them (`client_message`), the items to add, the approved terms and the signers. Internal events are recorded with `event(..., public=False)`.
- **Credit stages move only through `credit.services`.** Each function checks the current stage with `_require`. Keep the four-eyes rule: the agent who recorded the committee decision can't validate the payment.
- **Audit what matters.** Call `common.models.audit(...)` for each of these:
  - decisions
  - guarantees
  - disbursements
  - repayments
  - pool allocations
- **UI language is French.** Use the components in `frontend/src/components`. Add a prop rather than hard-code borrower wording into a shared component.
- **No git commits** unless the user asks for one.

## Checks before you finish

```powershell
cd backend; .venv\Scripts\python manage.py check; .venv\Scripts\python manage.py test
```

```powershell
cd frontend; npx oxlint src; npm run build
```

For a UI change, run the demo story in the browser at desktop width and at 375 px. The story is in `README.md`.
