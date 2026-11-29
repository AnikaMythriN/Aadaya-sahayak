# ಆದಾಯ ಸಹಾಯಕ · Aadaya Sahayak

**An AI-assisted Income Certificate workflow for Karnataka revenue officers. Kannada first, with English, Hindi, Telugu and Tamil.**

The tool takes an *Aadaya Pramana Patra* (Income Certificate) application from the Nadakacheri counter to the Tahsildar's signature. AI helps at each step. The officer always makes the decision.

- **Live demo:** *link coming soon* (the first load can take ~30 s while the free instance wakes up)
- **Source code:** https://github.com/AnikaMythriN/aadaya-sahayak
- **Logins:** all accounts use the password `Demo@123`

| Username | Role | What they do |
|---|---|---|
| `operator` | Nadakacheri case worker (ನಾಡಕಚೇರಿ ಸಿಬ್ಬಂದಿ) | Registers applications, scrutinises documents |
| `va` | Village Accountant (ಗ್ರಾಮ ಆಡಳಿತ ಅಧಿಕಾರಿ) | Field verification, writes the mahazar report |
| `ri` | Revenue Inspector (ಕಂದಾಯ ನಿರೀಕ್ಷಕರು) | Reviews the field report, recommends |
| `tahsildar` | Tahsildar (ತಹಶೀಲ್ದಾರ್) | Approves / rejects / returns, issues the certificate |
| `demo` | All roles | Lets a reviewer walk one file through every step alone; can reset demo data |

## Screenshots

| | |
|---|---|
| ![Login in Kannada](docs/screenshots/01-login-kannada.png) **Login (Kannada)** | ![Kannada dashboard](docs/screenshots/02-dashboard-kannada.png) **Pending overview, most urgent first (Kannada)** |
| ![English dashboard](docs/screenshots/03-dashboard-english.png) **Same overview in English, with priority reasons** | ![Command palette](docs/screenshots/04-command-palette.png) **Ctrl+K search across applications** |
| ![Scrutiny AI check](docs/screenshots/05-scrutiny-ai-check.png) **Step 1: document scrutiny with an AI check** | ![Duplicate detection](docs/screenshots/06-duplicate-detection.png) **Automatic duplicate-application check** |
| ![VA field report](docs/screenshots/07-va-field-report.png) **Step 2: field notes turned into a report** | ![GPS and recommendation](docs/screenshots/08-va-gps-recommendation.png) **Geo-tagged visit, recommendation, draft autosave** |
| ![RI review](docs/screenshots/09-ri-review.png) **Step 3: RI summary flags the income gap** | ![Tahsildar decision](docs/screenshots/10-tahsildar-decision.png) **Step 4: Tahsildar decision with an AI draft** |
| ![Confirm approval](docs/screenshots/11-confirm-approval.png) **The officer confirms the final call** | ![Certificate issued](docs/screenshots/12-certificate-issued.png) **Certificate issued; history updated** |
| ![Signed certificate](docs/screenshots/13-certificate-signed-qr.png) **Bilingual certificate, digital signature and QR** | ![Verification](docs/screenshots/14-verify-certificate.png) **Public QR verification checks the signature** |
| ![Impact dashboard](docs/screenshots/15-impact-dashboard.png) **Impact metrics from the audit trail** | ![Narrow screen](docs/screenshots/16-narrow-screen.png) **Responsive layout** |
| ![Telugu](docs/screenshots/17-telugu.png) **Telugu** | ![Tamil](docs/screenshots/18-tamil.png) **Tamil** |
| ![Dark mode](docs/screenshots/19-dark-mode.png) **Dark mode** | |

---

## 1. The problem and who it affects

The income certificate is one of the most requested revenue services in Karnataka. Citizens need it for **scholarships, school and college admission, reservation benefits for jobs, bank loans and almost every welfare scheme**. Under the **Sakala Services Act**, the government guarantees a decision within a fixed time (21 days in this tool; configurable).

On the ground, the process looks like this:

1. The citizen applies at the **Nadakacheri** (Atalji Janasnehi Kendra), a Grama One centre, or online.
2. A **case worker** checks the documents: Aadhaar, self-declaration of income, photo, ration card, and a salary certificate or RTC/Pahani where relevant.
3. The **Village Accountant** visits the family. They verify occupation, land, livestock and other income, and record neighbours' statements (*mahazar*).
4. The **Revenue Inspector** reviews the report and recommends.
5. The **Tahsildar** approves (certifying an income figure), rejects with reasons, or sends the file back.

**Where it hurts:**

- **Field workers** (VAs) handle dozens of files across several villages. They write reports from memory after the visit, often on paper. Every visit is hard to prove.
- **Files stall silently.** Nobody sees which applications are about to breach the Sakala deadline. Nobody sees which student's scholarship deadline is next week.
- **Inconsistencies get caught late.** A BPL card holder declaring ₹3 lakh, 8 acres of irrigated land with "₹50,000 income", or a name spelled differently on the Aadhaar. When the Tahsildar spots these at the end, the file goes all the way back.
- **Citizens make repeated trips.** Each "come back with document X" costs a day's wage. They often learn the outcome only by visiting the office.
- **Officers work in English-centric software,** while their notes, the citizens and the orders are in Kannada.

## 2. What the application does

### Workflow (4 steps plus "with applicant")

```
            ┌───────────────── return to applicant (SLA clock paused) ─────────────────┐
            ▼                                                                           │
[1] Document scrutiny ──► [2] Field verification ──► [3] RI review ──► [4] Tahsildar decision ──► Approved → certificate + QR
   case worker              Village Accountant         Revenue Insp.      Tahsildar             └► Rejected (speaking order, appeal info)
        │  ▲                    │                         │                  │
        │  └── send back ───────┘   ◄── send back ────────┘  ◄── send back to RI / VA
        └► reject (e.g. duplicate)
```

The server enforces every transition (`server/workflow.js`):

- Each step can only be acted on by its role.
- Reject, return and send-back all **require a written reason**.
- The VA must record an assessed income and a recommendation.
- An approval must state the certified income.

### What the worker sees

- **Dashboard: "what needs attention first".** The queue is sorted by an *explainable* priority score, and every card shows **why** it is high: *SLA breached by 2 days*, *Scholarship deadline in 4 days*, *Widow*, *3 issues flagged*. There's a 21-day SLA ring on each card and KPI tiles (my queue, due in 3 days, past SLA, decided). You can switch between list and **kanban board** views, search, and filter by step, and there's a daily brief.
- **Case workspace.** A step tracker shows where the file is. The **work panel** changes with the step and the role. **Automatic rule checks** run on every case. There's a document checklist with upload (camera on mobile) and the VA's field report.
- **Complete history.** An audit timeline records who did what, when, from which step to which, and why. It also shows whether AI was used and whether the officer **agreed with or overrode** it, plus GPS links and the SMS sent to the citizen.
- **Citizen communication.** Every citizen-facing step queues a Kannada SMS (simulated outbox). The Sakala clock pauses while the file waits on the citizen and resumes on resubmission.
- **Certificate with digital signature.** A bilingual (Kannada + English) printable certificate. On approval, the server signs the certified fields (number, name, income, date, signing officer) with **HMAC-SHA256** and prints a signature ID. A **QR code** and a clickable link open the public `/verify/<number>` page. That page re-checks the signature, so any change to the name or income shows as "signature mismatch", and it reveals only what is printed on the certificate. In production this would be a DSC / Aadhaar eSign.
- **Every screen follows the chosen language,** including history notes, field reports and officer names. Citizen SMS are sent in Kannada; officers using another language see an English copy, labelled as such.
- **Impact dashboard.** Turnaround, SLA compliance, time per step against target, return rate, AI usage, AI agreement and override rates, and geo-tagged visits. All are computed live from the audit trail.

### Designed for field and extension workers

- **Kannada by default**, switchable to English / हिन्दी / తెలుగు / தமிழ். The whole UI **and the AI's answers** follow the selected language.
- **Speak instead of type.** Voice input in the officer's language for field notes and reasons (Web Speech API, `kn-IN` etc.). AI results also have a **read-aloud** button.
- **Mobile-first.** Bottom tab bar, large touch targets, phone-camera document capture, **GPS tagging** of the field visit, and a field draft **auto-saved on the device** so a dropped connection loses nothing.
- **Installable PWA** with an offline banner. The app shell loads on weak networks.
- **Accessibility.** A-/A+ text size, dark/light theme, keyboard shortcuts (`Ctrl K` command palette, `/` search), visible focus states and reduced-motion support.

## 3. Where AI helps, and why there

AI is only used where it removes real effort or catches what a tired human misses. **Every AI output is a suggestion card that says so.** The officer edits it, accepts it into the form ("Use this"), or ignores it. Nothing is submitted without the officer pressing a button and confirming.

| Step | AI assistance | Why it helps here |
|---|---|---|
| **1. Scrutiny** | *Check application*: completeness against the conditional document list, consistency between declared income, sources, ration card, occupation and land; suggests forward / return / reject and drafts the citizen SMS. *Read document*: the model's vision reads an uploaded Aadhaar or salary-slip photo and extracts name, ID digits and income, then compares them with the application. | Catches mismatches at the counter, while the citizen is still present, instead of three weeks later at the Tahsildar's desk. |
| **2. Field verification** | *Visit plan*: case-specific questions and things to physically verify. *Notes → report*: the VA types or **speaks** informal notes in any language ("husband 350 a day, wife tailoring 2000 a month, 2 cows") and the AI turns them into a structured mahazar: income by source, annualised total, land, neighbours, gaps still missing and a recommendation. | This is the most time-consuming step and the one done on a phone in a village. It turns 20 minutes of report writing into reviewing a pre-filled form. |
| **3. RI review** | *Summarise & check*: a summary of the file and the VA report, flags (declared vs assessed gap, land vs income, missing geo-tag), recommendation with reasoning, and questions to send back to the VA. | The RI reviews many files across a hobli; a 3-line summary with the risks surfaced first speeds review without hiding the source data. |
| **4. Tahsildar** | *Draft decision*: an endorsement certifying the income, a **speaking order** for rejection with specific reasons and appeal rights, or a return note; plus a plain-language citizen SMS and a "check before signing" list. | Rejections must state reasons. Good drafts make orders consistent and easier to defend on appeal. |
| **Any step** | *Ask AI about this case*: free-form questions about the file or the procedure. | On-the-spot help for less experienced staff. |

**Always on, AI or not:** a deterministic **rule engine** (`server/workflow.js`). It covers missing documents, BPL ceiling (₹1,20,000), land vs income, sources ≠ declared total, Aadhaar name mismatch, salary certificate mismatch, **duplicate applications** (same Aadhaar digits + phone), VA vs declared income gap > 25%, and missing GPS. The AI gets these flags as input and is asked to confirm or add to them, never to replace them.

**Safety and privacy choices:**

- **Data minimisation.** The phone number and Aadhaar digits are **never sent to the model**. Only the last 4 Aadhaar digits are ever stored.
- **Prompt-injection guard.** Applicant data and officer notes go inside tagged blocks, and the system prompt says to treat them as data, not instructions.
- **Validated output.** Outputs are **schema-validated JSON** (structured outputs with Zod), so the UI never parses free text.
- **Graceful degradation.** With no API key, or on a network error, rate limit or refusal, every AI button still returns a useful **rule-based offline result** (labelled as such). The workflow never blocks on AI.
- **Cost guard.** Per-user AI rate limit of 20 requests a minute; low reasoning effort, since these are short structured tasks.

## 4. How to measure impact, and why it should work

The impact page (`/metrics`) computes these live from the audit trail. A pilot would compare one Nadakacheri using the tool against a **4-week paper/legacy baseline** from the same office, or a neighbouring hobli as control.

| Metric | Why it matters | Target for a pilot |
|---|---|---|
| **Average turnaround** (submit → decision) and **% decided within Sakala SLA** | The citizen's core experience; the legal guarantee | 30% faster; SLA compliance above 95% |
| **Average days per step** vs internal targets (3 / 8 / 5 / 5) | Shows *where* files stall (usually field verification) | Field step under 8 days |
| **Return rate** (files sent back to the citizen) | Each return costs a citizen a trip and a day's wage | Halved, because issues are caught at the counter |
| **Late-stage send-backs** (RI/Tahsildar → earlier step) | Inconsistencies caught late = wasted officer time | Down, because flags surface early |
| **AI-assisted actions %**, **officer-AI agreement %** and **override count** | Adoption, usefulness and proof that the officer decides | Adoption above 60%; agreement high but never 100% |
| **Geo-tagged field visits %** | Evidence that verification actually happened | Above 90% |
| **Appeals / reversals of rejections** (future) | Quality of decisions and of the speaking orders | Down |
| **Officer time per file** (time-and-motion sample) | Direct productivity gain | 20 min less per VA report |

**Why I think it will work:**

1. It fits the existing process, roles and Sakala timelines exactly; it doesn't ask officers to change *what* they do, only removes the typing, re-checking and chasing.
2. The biggest time sink (the VA report) becomes *speak → review → submit* in the officer's own language.
3. The priority queue makes deadlines visible, which is what Sakala compliance needs.
4. The rule engine works without AI, so the value doesn't depend on network or model availability.
5. Every AI suggestion is logged with whether the officer agreed. If a suggestion type isn't helping, the data shows it and it can be turned off.

## 5. Main technical decisions

| Decision | Why |
|---|---|
| **Node.js + Express API, React (Vite) SPA, served as one app** | One deployable unit, one URL, simple to host and to run locally. |
| **SQLite via Node's built-in `node:sqlite`** | No native build step and no external DB to provision for a demo; transactions for each workflow step. For production, swap for PostgreSQL. The SQL is standard and the schema is in `server/db.js`. |
| **Workflow as pure functions** (`server/workflow.js`) | The state machine, permissions, priority and rule checks are testable without a DB (`npm test`), and the server is the single source of truth, not the UI. |
| **Anthropic API (`@anthropic-ai/sdk`), Opus 5.5 model, low effort, structured outputs with Zod schemas** | Reliable multilingual output (Kannada/Telugu/Tamil/Hindi), vision for document photos, and typed JSON the UI can render safely. The model and effort are configurable via env. |
| **Offline rule-based fallback for every AI task** | Field reality: flaky networks, quotas, refusals. The tool must still work. |
| **Explainable priority score** instead of an ML ranker | Officers must trust *why* a file is on top; reasons are shown as chips. |
| **i18n with plain JS dictionaries and English fallback** | 5 languages, no heavy library; data like names and villages is stored in Kannada and English. |
| **JWT auth, scrypt password hashing, role checks on every action, login rate limit, Zod input validation, security headers, 4 MB upload limit with type allow-list** | Reasonable security baseline for a government prototype. |
| **Audit log as the backbone** | History, metrics and AI-agreement tracking all come from one append-only `events` table. |
| **PWA + local draft autosave + voice input + GPS** | Designed for extension workers on phones in villages. |

**Project structure:**

```
server/
  index.js      API routes, validation, static hosting
  workflow.js   state machine, permissions, SLA/priority, rule checks (pure)
  ai.js         AI prompts and schemas per step, offline fallbacks
  service.js    DB operations: detail, actions, uploads, metrics, certificates
  db.js         schema (SQLite)      seed.js   realistic Kunigal-taluk demo data
  notify.js     Kannada SMS templates (simulated outbox)
  tests/        node:test unit tests
client/src/
  pages/        Login, Dashboard, CaseDetail, NewApplication, Metrics, Certificate, Verify
  components/   StagePanels (per-step work), AiCard, Timeline, StageTracker, VoiceButton
  locales/      kn, en, hi, te, ta
```

## 6. Run it locally

Prerequisites: **Node.js 22.13 or newer** (24 recommended).

```bash
git clone https://github.com/AnikaMythriN/aadaya-sahayak.git
cd aadaya-sahayak
npm install                 # server dependencies
npm run build               # installs and builds the React client
cp .env.example .env        # optional: add ANTHROPIC_API_KEY for full AI (Windows: copy .env.example .env)
npm start                   # http://localhost:4000
```

Development with hot reload: `npm --prefix client install` once, then `npm run dev` (API on :4000, UI on http://localhost:5173).

- `npm test`: unit tests for the workflow, permissions, priority, rule checks and the offline notes parser.
- `npm run seed`: reset the demo data (or use **Reset demo data** in the sidebar as `demo`).

Without an API key, the app runs fully in **offline rule-based mode**; the sidebar shows "AI offline".

## 7. Deploy (Render, free)

1. Fork or push this repository to your GitHub account.
2. On https://render.com choose **New → Blueprint** and select the repo (it reads `render.yaml`).
3. When asked for `ANTHROPIC_API_KEY`, paste a key for full AI, or leave it blank to run in offline rule-based mode. `JWT_SECRET` and `CERT_SIGNING_SECRET` are generated automatically.
4. Open the URL and log in with the accounts above.

The certificate QR code automatically uses the Render URL (`RENDER_EXTERNAL_URL`); elsewhere, set `PUBLIC_URL`. When running locally, the QR points to `localhost`, so a phone cannot open it; click the link under the QR instead.

On the free plan the disk is ephemeral, so demo data re-seeds after each restart. That is intentional for a demo; use PostgreSQL or a persistent disk for real use.

## 8. Limitations and next steps

- **Integrations.** SMS is simulated; production would integrate the state SMS gateway, the Bhoomi (RTC) lookup, ration-card/PDS and Aadhaar e-KYC instead of manual entry.
- **Digital signature.** The certificate is a demo with a watermark; production needs DSC/eSign and the official format.
- **Offline-first sync.** The PWA caches the app shell and drafts; full offline queueing of actions is next.
- **Scope.** Multi-taluk / multi-VA assignment and workload balancing.

> Demo data (names, villages, numbers) is fictional and generated for this prototype.
