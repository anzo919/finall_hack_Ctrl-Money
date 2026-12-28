# Tamweel+ — Technical overview

## What the app does

Only two kinds of account can sign up: **Particulier** (role `borrower`) and **Organisation caritative** (role `org`). Lender agents are created by their institution, never through sign-up.

| Account or label | What it does here |
|---|---|
| **Particulier** | Builds a trust profile: ID, Kashy wallet, bank report, AI-read documents, garant, group. Then applies for credit. |
| **Label garant** | Not an account type. A person asks for it from their own account (`/garant`). It is granted after a review job (`GARANT_REVIEW`) re-checks every criterion in `guarantees/services.py`: verified identity, linked Kashy, a trust score of at least 73 (`GARANT_MIN_SCORE`), and income proven by function + income + 2 proofs or by a strong Kashy history. Then the person accepts or declines guarantee requests within a capacity. `/me` returns `garant` (none, draft, pending, active or rejected). |
| **Guarantee Group** | People who pool their scores. It is not an account: a group belongs to its coordinator and has members. |
| **Organisation caritative** | Donates to the regional monthly pool and runs its allocation. |
| **Lender agent** | Works for one institution (Enda, Taysir, Advans). Instructs files, records the committee decision, validates payments (a second agent). |

**Kashy comes first.** Tamweel+ runs on the Kashy wallet (https://kashy.tn): loans are paid into it, instalments and donations are taken from it, and its history feeds the score. Right after sign-up, people and charities go to `/connect/kashy` to link or create their wallet, and `RoleLayout` sends them back there while `/me` says `wallet.status` is `none`. The demo shows a simulated Kashy consent page, clearly marked as a simulation, with no password field. The real flow redirects to Kashy and back with a token. The home page shows the wallet's balance and latest movements (`GET /api/wallet/`, `KashyWalletCard`).

**The profile is a set of sections, in any order.** The 4-step onboarding (identity, bank, documents, analysis) is a first pass where every step can be skipped. « Mon profil » (`/app/profile`) then has one section per source of trust, each with the score points it still brings. Documents can be added at any time: each upload re-reads every piece of the person, cross-checks them, and rebuilds the activity map. Confirmed facts stay confirmed while their value is unchanged.

## Stack

- **Backend:** Django 5.2 + DRF + SimpleJWT. The JWT claims carry `role` and `name`.
- **Database:** SQLite (`backend/db.sqlite3`), with a 20 s lock timeout. Transactions start in `IMMEDIATE` mode: a transaction that reads then writes (assistant confirm, lender actions) waits for a job that is writing, instead of failing at once with « database is locked ».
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
| `assistant` | `AgentThread`, `AgentMessage`, `AgentAction`; the closed tool list (`tools.py`), the reading (`brain.py`), the `ASSISTANT_TURN` job |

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
2. The handler (`documents/handlers.py`) runs either `gemini_extract` or `offline_extract`. Gemini reads each piece in its own call (four at a time, plus one call for the voice note and project text), so the progress follows the pieces actually read (8 → 70 %, with `Job.stage` such as « Pièce lue 3 sur 5 : steg.jpg »), then each reasoning step (classification, fixed costs, suppliers, sales, cross-document links, facts) reports its own stage up to 100 %. The AI only **reads**: per piece it returns the kind (`cin`, `patente`, `facture`, `utilite`, `ccp`, `ventes`, `recu`, `bilan`, `autre`), dates, period, amounts, arrears, address, line items, handwritten sales lines, and from the voice note the credit use, customer profile, cash share and opening days. A STEG, SONEDE or telecom bill is always `utilite`, never a supplier.
3. `rebuild_graph` then runs `documents/insights.py:analyse` over **all** the borrower's analysed documents (not only the new batch). Plain code computes every figure and writes the calculation next to it:
   - utilities normalised to a month (bimonthly STEG, quarterly SONEDE) and arrears checked;
   - one handwritten day of sales stays visible as observed, and a monthly figure is added as an estimate, flagged when it is far above purchases;
   - stock purchases per month only when the invoices span at least 20 days; otherwise they are shown as observed purchases and never extrapolated;
   - the same address across several pieces, and the observed gross margin (median, per piece price, 0–60 % only) when an item bought on an invoice is resold in the sales book (cross-document links);
   - the estimated surplus is sales × observed gross margin − fixed costs, computed from the rounded figures shown (so the formula on screen gives the same result), never sales minus a few invoices;
   - amounts read on pieces are worded as found *on the pieces provided*; monthly sales are a prudent range (± 30 % for one day, ± 20 % up to a week, ± 10 % beyond), rounded to 10 or 50 DT;
   - `live_graph` returns `quality`: **proof reliability** (verified identity, patente, matching address, no arrears, plausible margin, Kashy, CCP) and **file coverage** (sales days, invoice span, utility months, voice note: Partielle / Modérée / Solide) with next steps. They are kept apart: few invoices lowers coverage, never reliability. `ActivityGraph` takes `audience="lender"` for the lender wording;
   - the centre label comes from the AI's precise activity, else the patente; the credit pillar holds only a stated financing goal;
   - patente seniority, CCP account.
   The result is a graph template (`BorrowerProfile.activity_map`, `version: 2`): nodes in five pillars (`identity`, `suppliers`, `sales`, `fixed`, `credit`), each with an evidence level (`proven`, `estimated`, `declared`, `verified`), its source document ids and the fact it proposes.
4. `documents/graph.py:sync_facts` keeps one `ProfileFact` per node (`ProfileFact.node`). A decided fact keeps its status while its value is unchanged.
5. `documents/graph.py:live_graph` is what the API returns (`GET /api/profile/` → `activity_map`). It merges the template with the current fact statuses: rejected nodes disappear, confirmed ones turn solid, and live checks (identity, Kashy, project text) are added. It also returns `metrics` (sales, stock, fixed costs, margin, estimated surplus) and the source `documents` with their URLs. The lender file freezes `live_graph(..., confirmed_only=True)`. A dashboard or a printable credit report should read this same structure.
6. The frontend polls `…/status/` (`useJobPoll`) and shows the facts and the graph (`ActivityGraph`). The borrower confirms or rejects each fact from the list or from the graph's detail panel, which also previews the source piece. Only confirmed facts feed the score and the lender file.

## Jobs

`common/jobs.py`:

- `@job_handler(kind)` registers a function.
- `create_job` supersedes any active job for the same subject.
- `enqueue` starts a daemon thread after the transaction commits.
- Failed jobs can be retried up to 3 times.
- `set_progress` updates the progress shown to the user.

With `JOBS_ASYNC=False` (used in tests), jobs run inline.

## The assistant

A borrower opens « Assistant » (bottom right of every page) and writes what they want: « je veux un crédit de 4 000 TND chez Enda sur 18 mois ». The pattern comes from the Optiflows liability chat.

- **The model reads, code decides.** `brain.py` asks Gemini for one JSON object: a tool from a closed list and the values it read. The person's text is wrapped in `<message_personne>` and treated as data. When Gemini fails (quota, network), keywords read the message instead (`read_offline`): amounts, « 2 ans », phone numbers, institutions, banks.
- **Every value is checked by code** (`tools.merge`): choices against live options, amounts and durations against the chosen offer's bounds, phones as 8 digits. Only offers the person's score opens are offered. When the person names a lender their score doesn't open yet, the answer says so with the threshold.
- **It asks one question at a time, in the conversation,** and fills the form itself; the card shows the form filling up. Choices come as answer buttons. Nothing is invented; values the app already knows (the project description) are filled in.
- **The action in progress comes first.** A plain answer fills the question just asked, even when it talks about something else (« c'est pour mon projet » answers « à quoi servira le crédit ? »). Another request does not replace it: the assistant asks to finish or « annuler ». A question mid-way (score, « et ma demande ? ») is answered, then the question is asked again.
- **Nothing changes before « Confirmer ».** The card shows a recap and the consent text. Confirming runs the same functions as the pages (`credit.views.create_request`, `guarantees.views.request_guarantee`, `profiles.views.start_bank_verification`), so the same rules apply, and records `audit('assistant.action')`.
- **Tools:**
  - actions: credit request (an offer or the solidarity fund), ask a garant, verify the bank, describe the project
  - answers from code (the model never states a figure): score tips, open offers, request status, Kashy balance
  - a link to the right page for what the assistant doesn't do itself: CIN photos, documents, group, garant label, donations
- No money moves through the assistant (no donation, no repayment).

### Voice and languages

- **Understanding.** People can write or speak French, English or Tunisian, in Arabic script or in 3arbizi (« n7eb kridi b 4000 dinar 3la 18 chhar »). Before any keyword rule, `assistant/lang.py` `normalize()` rewrites Arabic-script words, Arabic digits and number words, English and 3arbizi into the French keywords the rules expect. `fold()` drops non-ASCII, so the mapping has to happen first. Order matters: « صندوق التضامن » is matched before « ضامن ». Free-text answers (the purpose of a credit) are kept exactly as said.
- **Replies.** Each message is answered in the language it is written or spoken in. `assistant/lang.py` `detect_language()` reads the text (Arabic script or 3arbizi = Tunisian, English words, French words). A message with no sign, such as « 3000 », keeps the conversation's language, unless the panel's FR / EN / تونسي chip changed since (`services.conversation_lang`). The user message stores `{lang, chip}`, and every assistant message carries the `lang` it answers in (`message_public`). The backend writes French (or English and Tunisian when Gemini words the answer). The panel shows and reads each reply in its `lang` through `translate(text, lang)`, which uses `lib/i18n/tn.js` and `lib/i18n/en.js` (English covers only the conversation and the robot's narration). Replies are read with a voice of that language. The robot speaks the conversation's language. A tapped answer (a choice button, the card's form) carries no sign of a language: `assistant/actions/<id>/answer/` takes the chip as `lang`, and `services.fill` keeps the conversation's language. The form card (`ActionCard`, prop `tr`), the choice buttons, link labels and tapped answers are shown in the conversation's language too. The panel's own chrome follows the site language.
- **Voice** (`pages/assistant/useVoice.js`).
  - **Dictation** uses the browser's Web Speech API (`fr-FR`, `en-US`, `ar-TN`; chips under the input pick the language), with a recording kept alongside. Many browsers have the API but no working service. Opera, Brave, Avast Secure Browser and Vivaldi record straight away (user agent check). Edge can answer `network`, and Chrome behind an antivirus that filters HTTPS hears the speech but returns no words. Then the recording goes to `assistant/voice/` and later clicks record directly (`sessionStorage tamweel.voiceEngine`). Without the API (Firefox) it records from the start. A recording stops 1.6 s after the person stops talking, or when they press the red button.
  - **Server transcription** (`assistant/voice.py`). The ASSISTANT_TURN job sends the recording to Gemini's light models (`TRANSCRIBE_MODELS`, each with its own daily free quota, separate from the analysis models), replaces the « 🎤 Message vocal » placeholder with the words, then reads them like a typed message. The audio is dropped from the job payload. When Gemini is unavailable (no key, daily free quota used up), the assistant asks the person to write instead.
  - **Replies** are read aloud with `speechSynthesis`: an `ar-TN` voice, else any Arabic voice, for Arabic text, and a French voice otherwise. Without an Arabic voice installed, the French text is read. A near-silent tone keeps the sound card awake while the assistant talks, and each sentence starts after a short gap, because Chrome on Windows clips the first words otherwise. The header button mutes the voice. The microphone never reopens by itself after a reply: the person presses it to answer. Tunisian is read by Gemini, not by the browser, because browsers have no Tunisian voice and Windows offers none for Tunisia. `assistant/speech.py` runs an ASSISTANT_SPEECH job (POST `assistant/speech/` `{text}`, then `…/<key>/status/` and `…/<key>/audio/`) with the speech models of `SPEECH_MODELS` (API v1beta; 2.5 to 9 s a sentence; the free tier allows about 10 calls a day per model, and a model out of quota is skipped until Gemini's retry time). Audio far longer than its text (over 1.5 s + 0.15 s a character) is refused and the next model tried: the lite TTS model adds words of its own, so it is left out. `load_dotenv(override=True)`: the key in `backend/.env` wins over a `GEMINI_API_KEY` set in Windows. Speech is asked for sentence by sentence, all at once, and played in order, so the voice starts when the first sentence is ready. Each WAV is kept in `media/assistant_speech/`, named by the sentence's hash, so each sentence costs one call ever and then plays at once. `manage.py warm_speech` reads ahead every fixed Tunisian sentence of the assistant and the robot (from `tn.js`); run it again until it reports nothing left; it also redoes cached audio that fails the length check. Before a robot flow, the panel requests all its Tunisian lines at once. If Gemini can't speak, an installed Arabic voice reads the text, else the French text is read.
  - **The robot talks too.** `runSteps(steps, { narrate })` reads each step's label aloud (translated in Tunisian mode) while it does the step. The next step waits for the sentence to end, so voice and actions stay together. Stopping the robot stops its voice.

### The robot (agent overlay)

A glossy 2.5D SVG robot (`components/agent/RobotAvatar.jsx`, states `idle`, `thinking`, `moving`, `clicking`, `typing`, `success`) rests bottom right on every borrower page. Its menu opens the conversation or runs a flow: guided tour, solidarity request, ask a garant, bank check.

- **Steps.** `context/AgentContext.jsx` runs a list of `AgentStep`s: `navigate`, `scroll`, `click`, `type`, `highlight`, `wait`. Use `useAgent()` (`context/useAgent.js`) for `runSteps(steps)`, `stopAgent()`, `isRunning` and `state`. `components/agent/AgentOverlay.jsx` draws the robot flying beside each target, the glowing ring, the click ripple and the « Arrêter » pill. Escape stops it, before a dialog underneath can close.
- **Targets.** Each step names a `data-agent-target` placed on the pages. Typing goes through the native value setter and an `input` event, so React's controlled fields update. Selects get `change` and the nearest option.
- **Safe by default.** Send buttons carry `data-agent-final`. The robot never clicks them: it rings them in yellow and waits for the person's click. It also never ticks a consent box. If the form the robot works in leaves the page (the person closes the dialog or sends another way), the robot stops quietly instead of waiting on an empty spot.
- **From the conversation.** A ready action has `steps` (`assistant/tools.py` `agent_steps`). The card's « Le faire avec moi dans la page » runs them. When the person sends from the page, the conversation closes the action (`done_elsewhere`). This is the hook for a server-driven agent: return `AgentStep`s and call `runSteps()`.

## Credit flow

The stages follow the financing procedure of a Tunisian IMF:

```
SUBMITTED ─(agent opens file)→ INSTRUCTION ─→ PRE_COMMITTEE ─┬─ accord ──────→ OFFER ─→ CONTRACT ─→ PAYMENT ─→ DISBURSED ─→ CLOSED
                                   ▲                         ├─ ajournement → POSTPONED ─(client replies)─┘ back to INSTRUCTION
                                   └─────────────────────────┘└─ refus ──────→ REJECTED
                                                    OFFER ─(client declines)→ WITHDRAWN
  any stage up to OFFER ─(client withdraws)→ WITHDRAWN
```

| Stage | Who acts | What happens |
|---|---|---|
| SUBMITTED | client | Consent given. `build_file` freezes the file into `file_snapshot`: score with the institution's weights, facts, activity map, documents, garant, group, Kashy summary and bank report. Eligibility is checked on submit. The decision is due in 5 days, or 3 for a renewal (a previous funded request at the same institution). |
| INSTRUCTION | agent | Visit (date shown to the client), morality check, analysis. Notes stay internal. |
| PRE_COMMITTEE | agent | Opinion: proposed amount, months and conditions. Needs the visit done and both notes. |
| committee | agent | Decision with minutes (PV). `accord` sets the approved terms (they default to the opinion). `refus` needs a message for the client. `ajournement` needs the list of items to add. |
| OFFER | client | Accepts or declines the approved terms. On accept, the signers are fixed: the client plus every garant whose guarantee was accepted. |
| CONTRACT | client + garants | Each signer confirms they read the contract. The last signature moves the request to PAYMENT. |
| PAYMENT | second agent | Four-eyes: the agent who recorded the decision can't validate. Due within 24 h. Validation calls `disburse`. |
| DISBURSED | — | `disburse` credits Kashy (mocked) with the approved amount and creates the schedule. `repay` debits Kashy, marks the next installment paid and recomputes the score. The last payment moves the request to CLOSED. |

- **Withdrawal.** Until the contract is signed (SUBMITTED to OFFER, POSTPONED included) the client can take the request back with an optional reason (`services.withdraw`). It moves to WITHDRAWN, the reason goes to the journal, the action is audited, and the client can apply again at once. From CONTRACT on, it can't be withdrawn.
- A guarantee or group added later strengthens the next request, not this one. A client reply after an ajournement refreshes `file_snapshot`.
- **Client view vs internal view.** `request_public` gives the client the status, a 7-step `timeline` (done / current / attention / failed / upcoming), the visit date, `client_message`, `requested_items`, the approved terms, the signers and the public events. `request_lender` adds the file, the notes, the opinion, the minutes, who decided and validated, the SLA and the full journal, internal events included.
- **Journal.** `CreditEvent` records every step with its actor and a `public` flag. The client sees only public events, without agent names.
- **SLA.** `services.sla(req)` returns the deadline for the current stage (`decision_due` until the committee, 24 h after the contract for the payment). The lender queue shows it on each row.

Social requests (`social=True`, at most 10 000 TND) have no institution. They stay SUBMITTED until the monthly pool allocation, which records the accord and disburses them directly. Their tracker has 3 steps.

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
| Profile | `profile/`; `profile/identity/` (`id_photo` + `id_photo_2`, the two faces of the CIN in any order); `profile/kashy/connect/` (`{create}`; people and charities); `wallet/` (Kashy balance and movements); `profile/bank/verify/` (POST to start, GET for status); `profile/facts/`; `profile/facts/<id>/<confirm\|reject>/`; `profile/facts/all/<confirm\|reject>/` |
| Documents | `documents/`, `documents/batches/`, `documents/batches/<id>/`, `…/status/`, `…/retry/` |
| Score | `score/` (with `history` and `previous`) |
| Garant | `garant/profile/` (with `criteria` and `ready`), `garant/documents/`, `garant/submit/` (POST files the label request, GET is its review status), `garant/requests/`, `garant/requests/<id>/<accept\|decline>/` |
| Guarantees | `guarantees/requests/`, `guarantees/requests/<id>/cancel/` |
| Groups | `groups/mine/`, `groups/<id>/invite/`, `groups/<id>/join/` |
| Credit | `offers/recommended/`, `credit/requests/`, `credit/requests/<id>/`, `credit/requests/<id>/repay/`, `credit/requests/<id>/<reply\|accept-offer\|decline-offer\|sign\|withdraw>/`, `credit/contracts/` (garant), `credit/contracts/<id>/sign/` |
| Lender | `lender/requests/`, `lender/requests/<id>/` (opening it starts the instruction), `lender/requests/<id>/<instruction\|opinion\|committee\|validate-payment>/` |
| Assistant | `assistant/speech/` (POST `{text}`: Tunisian audio by Gemini, cached; `…/<key>/status/`, `…/<key>/audio/`), `assistant/thread/` (messages, open action, suggestions), `assistant/messages/` (POST `{text, client_msg_id}`, 202 + job), `assistant/voice/` (POST multipart `audio`, `lang`: a recording to transcribe, 202 + job), `assistant/messages/<id>/status/`, `assistant/actions/<id>/<answer\|confirm\|cancel>/`, `assistant/reset/` (borrowers only) |
| Solidarity | `solidarity/pools/current/?region=`, `solidarity/pools/<id>/donate/`, `solidarity/pools/<id>/allocate/` (org only) |

Throttles follow the Optiflows set: `login`, `token_refresh`, `burst_*`, `read_user`, and `heavy` for uploads.

## Frontend layout (`frontend/src/`)

- **`components/`:** the Tamweel+ UI kit, grouped by domain. Everything is exported from `components/index.js`. `/kit` shows the gallery.
- **`lib/`:**
  - `api.js`: axios with a Bearer token, one shared refresh promise and a forced logout
  - `authSession.js`
  - `format.js` (TND, dates, phones)
  - `constants.js`
  - `credit.js`: active statuses, status badges, `currentRequest`
- **`lib/i18n/`:** the interface language. French is the source; « تونسي » is Tunisian dialect in Arabic script, right to left.
  - `index.js`: `lang` (localStorage `tamweel.lang`), `setLang` (saves, then reloads the page), `translate(text)` and `applyDocumentLanguage()` (`<html lang="ar-TN" dir="rtl">`).
  - `en.js`: `EN`, English for the assistant's conversation only.
  - `tn.js`: `TN`, keyed by the exact French text (pages, server statuses, steps, score, errors, assistant phrases), and `TN_PATTERNS`, regexes for texts with numbers, dates or names. A text not found whole is translated sentence by sentence, joining neighbours when a longer phrase is known.
  - `domTranslator.js`: in Tunisian mode, a MutationObserver translates every text node and the `placeholder`, `aria-label`, `title` and `alt` attributes as React renders them, including texts from the server. Components keep writing French. User content (chat bubbles, names) carries `translate="no"`; field values are never touched.
  - `translate(text, 'tn')` ends with `keepNumbers`: the space inside an amount (« 50 000 ») becomes a narrow no-break space and « د.ت » sticks to its amount. In right-to-left text a plain space between two numbers is read right to left, which showed « 000 50 ». `assistant/speech/` reads such spaces as plain spaces, so the voice cache still matches.
  - The activity map's words come from the server (`documents/graph.py`, `documents/insights.py`). Their Tunisian is in the « Activity map » part of `tn.js`, with patterns for amounts, dates and counts. A new label or explanation there needs an entry too, and a composed line should keep each piece in its own element so the page translation can find it.
  - Add a key to `TN` when you add a French text. Layout uses logical Tailwind utilities (`ms-`, `pe-`, `start-`, `text-start`, `rtl:`) so it mirrors on its own. `ui/LanguageSwitch.jsx` is the FR / تونسي switch in the top bar and the public header.
- **`context/AuthContext.jsx`:** user bootstrap, `login`, `register`, `logout`, and `homeFor(role)`.
- **`hooks/`:** `useApi` (GET + reload) and `useJobPoll`.
- **`pages/`:**
  - `public/`: landing, login with demo accounts, register
  - `borrower/`: dashboard (with the Kashy wallet), `Profile.jsx` (« Mon profil » sections), the 4-step onboarding wizard with skippable steps, documents, garants, group, requests. `RequestStage.jsx` is the card for the current stage: postponed reply, offer, contract, payment, repayments.
  - `lender/`: queue grouped by stage with SLA badges; `LenderWorkflow.jsx` holds the instruction, opinion, committee and payment forms, the internal record and the journal
  - `garant/` (including `ContractsToSign.jsx`), `org/`, `shared/Solidarity.jsx`
  - `RoleLayout.jsx`: navigation for each role and the route guards
  - `assistant/`: `Assistant.jsx` (launcher + panel on every borrower page), `useAssistant.js` (thread, job polling, card actions) and `useVoice.js` (dictation, recording fallback, spoken replies and the robot's narration). The views are `components/assistant/` (`AssistantPanel`, `ActionCard`, `AssistantLauncher`).

## Moving beyond the demo

- **Kashy and bank:** replace the inside of `integrations/*_client.py` with the real APIs.
- **Postgres:** change `DATABASES`. The models need no change.
- **Jobs:** the `Job` table and handler registry already match the Optiflows durable runner. Switching to Celery means changing only `enqueue`.
- **Score weights:** agree them with partner IMFs and store them in each `Institution.weights`.
