# Tamweel+

Tamweel+ gives Tunisians with no bank history, such as artisans, small traders and people in remote regions, a trust score that microfinance institutions can lend against.

The score is built from:

- Kashy wallet activity
- a verified bank account
- paper documents read by AI
- garants
- Guarantee Groups
- repayments

A regional solidarity pool funds the social requests with the most local impact.

- **Backend:** Django 5.2, DRF and SimpleJWT, with SQLite and thread-based jobs.
- **Frontend:** React 19, Vite 8 and Tailwind 4.

The architecture is described in [docs/TECHNICAL_OVERVIEW.md](docs/TECHNICAL_OVERVIEW.md). Rules for changing the code are in [AGENTS.md](AGENTS.md).

## Run it locally

You need Python 3.11+ and Node 20+.

### Backend (port 8000)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_demo
.venv\Scripts\python manage.py runserver 127.0.0.1:8000
```

To start the demo again from a clean database, run `seed_demo --reset`. It flushes everything first.

### Frontend (port 5173)

```powershell
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173. The API address defaults to `http://127.0.0.1:8000`. To change it, set `VITE_API_BASE_URL` in `frontend/.env`.

### AI

When `GEMINI_API_KEY` in `backend/.env` is empty, document analysis uses a deterministic offline extractor, so the demo works without a key. The analysis screen shows which engine ran.

The demo documents are in `demo/`: a CIN (both faces), two supplier invoices, a sales book page, a STEG bill and a patente, for Nour, a grocer in Ariana. Analysis reads them for real with a Gemini key.

The offline extractor recognises a piece by its file name (`cin`, `patente`, `steg`, `sonede`, `ccp`, `cahier`/`ventes`, anything else is a supplier invoice). `manage.py demo_pieces --phone <phone> --out <folder>` draws placeholder pieces stamped SPÉCIMEN if you need a set that matches a borrower without a key.

Upload the documents with a voice note on **Mes documents** to fill the five pillars of the activity graph.

## Demo accounts

Every demo account uses the password `demo1234`. The login page also has one-click buttons for the main four.

| Phone | Who | Role |
|---|---|---|
| 22 111 222 | Sarah Ben Salah, weaver in Kairouan, fresh profile | Particulier |
| 98 765 432 | Ahmed Ben Ali, person with the garant label | Particulier (label garant) |
| 70 000 001 | Leila, agent at Enda Tamweel | Lender agent |
| 70 000 003 | Sami, back-office at Enda Tamweel (validates payments) | Lender agent |
| 70 000 002 | Karim, agent at Taysir | Lender agent |
| 71 000 001 | Association Solidarité Kairouan | Organisation caritative |
| 22 333 444 | Amel, coordinator of the weavers' cooperative group | Borrower |
| 22 444 111 / 222 / 333 | Mohamed, Fatma, Youssef, social requests waiting in the Kairouan pool | Borrower |
| `admin` | Django admin (`/admin/`) | Superuser |

## The demo story

0. A new account (**Créer un compte**, Particulier or Organisation caritative) goes straight to the simulated Kashy page to link or create its wallet. The home page then shows the Kashy balance and latest movements.
1. **Sarah** (22111222) goes to **Mon profil**. Each section can be done in any order:
   - verifies her ID (both faces of the CIN)
   - verifies her bank
   - uploads three invoices and a voice note (she can add more pieces later: the map is rebuilt)
2. The AI analysis builds her activity map. She confirms the extracted facts and her score rises.
3. On **Mes garants** she asks Ahmed (98765432) to be her garant. **Ahmed** accepts on his garant page.
4. On **Mon groupe** Sarah joins the weavers' cooperative. Her score rises again.
5. On **Mes demandes** Sarah applies to Enda Tamweel. Her tracker shows 7 steps and the date the decision is due (5 days, or 3 for a renewal). « Retirer ma demande » takes it back until the contract is signed, so the story can be replayed.
6. **Leila** (70000001) opens the file and runs the instruction:
   - plans the visit (Sarah sees the date), marks it done, writes the morality check and the analysis (Sarah never sees these notes)
   - writes her opinion (amount, months, conditions) and presents the file to the committee
7. Leila records the committee decision with its minutes:
   - **Ajournement**: Sarah sees what to add, adds it and replies. The file goes back to instruction with a new 3-day deadline.
   - **Accord**: for example 7 000 TND over 20 months instead of the 8 000 / 24 asked.
   - **Refus**: Sarah sees only the message written for her.
8. Sarah accepts the offer and signs the contract. **Ahmed** signs it too, as her garant, on his garant page.
9. **Sami** (70000003) validates the payment. Leila can't: the agent who decided can't also release the money. The 7 000 TND land on Sarah's Kashy and her schedule starts.
10. Sarah repays her first installment.
11. The **Association** (71000001) runs the month's allocation. The pool funds the Kairouan social requests in priority order, skipping any it can't cover in full. With the seed's 7 950 TND it funds Mohamed (4 500) and Youssef (2 200). Fatma's 3 000 TND request waits for next month.
12. Any borrower can do steps 3, 5 and the bank check by asking the **Assistant** (bottom right), for example « Je voudrais un crédit de 4000 dinars chez Enda sur 18 mois ». It asks its questions one at a time, fills the form and sends nothing before « Confirmer ».
13. The robot at the bottom right runs flows in the real pages: guided tour, solidarity request, garant, bank. It fills the fields and stops on the send button for you to click. « Arrêter » or Escape stops it.
14. The **FR / تونسي** switch in the top bar shows the whole site in Tunisian, right to left. In the assistant, the micro button takes French, English or Tunisian (« n7eb kridi b 3000 dinar »), and the assistant reads its replies aloud. The robot also says each step aloud as it does it. When the browser's own dictation doesn't work (Edge, Brave, Avast, or HTTPS filtering by an antivirus), the recording is transcribed by Gemini on the server.

## Checks

```powershell
cd backend; .venv\Scripts\python manage.py test
```

```powershell
cd frontend; npx oxlint src; npm run build
```

The backend tests play the whole demo story through the API. They also cover pool ranking and the role and ownership rules.
