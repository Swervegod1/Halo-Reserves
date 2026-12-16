# Halo Reserve — Quantum-Protected Banking, $0 Gig Cashout & 1–10,000 XP Social Score

> **Your money stays private. Only your 1–10,000 XP Social Score is public.**
> Halo Reserve combines post-quantum cryptography (**ML-KEM-1024 + ML-DSA-87**), **$0 instant gig cashouts** (DoorDash, Uber Eats, Amazon Flex, eBay, Fiverr, Grubhub), **P2P friend loans & private asset-backed credit**, **Firebase Auth + Firestore**, **Google Drive / Google Picker / Google Forms**, and **Gemini AI** (Decisions API, Embeddings Smart Match, Document Analyzer, Deep Research Agent, Multi-Turn Advisor, Editable Layered SVG Studio, and Playable Halo World).

---

## System Architecture

```mermaid
flowchart TD
  subgraph Client["Halo Reserve Web App (React 19 + Vite 8 + Tailwind v4)"]
    UI["Consumer Dashboard & Metallic Card"]
    SOC["Social Score Hub (Connected Networks, What-If Simulator, Vouches, Disputes)"]
    STUDIO["Studio & Workspace (Live Themes, Editable SVG, Drive, Picker, Forms)"]
    WORLD["AI Hub & Playable Halo World"]
    CHAT["Floating Halo AI Advisor Drawer"]
    PQC["Client Hybrid PQC Vault (ML-KEM-1024 + X25519 + ML-DSA-87 + Ed25519)"]
  end

  subgraph Firebase["Firebase Auth & Cloud Firestore"]
    AUTH["Google Sign-In + Workspace OAuth Scopes"]
    DB["Owner-Isolated Firestore Collections (/users/{uid}/...)"]
    RULES["Eight-Pillars Hardened firestore.rules"]
  end

  subgraph Workspace["Google Workspace APIs (Client-Side OAuth)"]
    DRIVE["Google Drive v3 (Browse, Pin, Export Snapshots)"]
    PICKER["Google Picker Widget (Attach Moodboards, Diplomas, Deeds)"]
    FORMS["Google Forms API (Create Vouch, Loan & Asset Forms + Sync Responses)"]
  end

  subgraph Server["Express Backend (server.ts · Port 3000)"]
    CHAT_API["POST /api/ai/chat (gemini-4-hydrogen / gemini-3.5-flash-lite)"]
    DECIDE_API["POST /api/ai/decide (gemini-decision-1 · v1beta Decisions API)"]
    EMBED_API["POST /api/ai/embed-match (gemini-embedding-2 · Cosine Similarity)"]
    DOC_API["POST /api/ai/analyze-doc (gemini-4-hydrogen · PDF/DOCX/XLSX/PPTX)"]
    SVG_API["POST /api/ai/svg-layers (DOMPurify-Sanitized Layered SVG)"]
    RESEARCH_API["POST/GET /api/ai/deep-research (deep-research-preview-04-2026)"]
    ORACLE_API["POST /api/ai/knowledge-check & /api/ai/arbitrate"]
  end

  Client --> Firebase
  Client --> Workspace
  Client --> Server
```

---

## Core Features

### 1. 1–10,000 XP Social Score Command Center (`src/components/PeerGraphView.tsx`, `src/engine/haloEngine.ts`)
- **5 Weighted Core Pillars (0–9,500 XP)** + **Peer Community Modifier (`-500` to `+500` XP)**:
  1. **Skills & Degrees (up to 2,000 XP)** with exponential recency decay (`e^{-0.05Δt}`) and 3-minute AI knowledge checks.
  2. **Work Seniority & Gig Income Velocity (up to 2,500 XP)** with volatility dampening.
  3. **On-Time Payment & Repayment History (up to 2,500 XP)** with quadratic maturity curve.
  4. **Zero-Knowledge RWA Collateral Coverage (up to 1,500 XP)** for private homes, 401(k)/IRAs, vehicles, and life insurance.
  5. **Social Graph & Bot-Filtered Authenticity (up to 1,000 XP)** dynamically computed from connected social platforms (LinkedIn, X, GitHub, YouTube, Instagram, TikTok).
- **Connected Social Platforms Manager**: Toggle platforms on/off to see instant XP recalculation, run **AI Bot & Authenticity Checks** via `gemini-decision-1`, and sync to Firestore.
- **Interactive Social Score What-If Simulator**: Drag sliders for extra verified networks, human followers, independent client vouches, and cleared disputes to preview exact XP gain and Trust Tier upgrades (`Prime Sovereign` ≥ 9,200 XP, `Prime Gold` ≥ 8,500 XP).
- **Anti-Collusion Friend Vouches (+1 XP)** & **Receipt-Gated Fair Disputes (-1 XP)**: Jaccard graph-cluster dampening (`γ = 1 / (1 + 4·J)`) neutralizes vouch rings while rewarding independent clients; every `-1 XP` dispute requires a real transaction receipt and carries a 50 XP refundable bond when challenged.
- **Calibrated AI Trust Judge (`gemini-decision-1`)**: Evaluates vouches, social profiles, and disputes with zero-token calibrated `noul` (yes/no probability), `choice` (trust routing), and `score` (ordered credibility rubric).
- **Smart Semantic Peer & Deal Matcher (`gemini-embedding-2`)**: Embeds queries and matches peers, borrowers, and escrows by exact cosine similarity.

### 2. Private Quantum Vault, $0 Gig Cashout & P2P Credit
- **Hybrid Post-Quantum Vault (`src/engine/pqcVault.ts`)**: Real client-side **ML-KEM-1024 + X25519** key encapsulation, **ML-DSA-87 + Ed25519** dual signatures, and **ZK Solvency Proofs** (prove balance floors or RWA coverage without revealing balances).
- **Instant $0 Gig Cashout (`src/components/GigPayView.tsx`)**: Connect DoorDash, Uber Eats, Amazon Flex, eBay, Fiverr, and Grubhub; underwrite instant RTP/Same-Day ACH advances with `$0.00` fees and duplicate-batch locks.
- **Borrow, Lend & Private RWA (`src/components/CreditRwaView.tsx`)**: 0% friend loans, P2P lending marketplace, 10.4% yield pools, private RWA vaults, universal escrow, and scoped agentic sub-wallets.

### 3. Google Workspace, Editable SVG Studio & AI Hub
- **Google Drive & Google Picker (`src/components/WorkspaceStudioView.tsx`, `src/lib/workspaceApi.ts`)**: Browse Drive files, attach moodboards/diplomas via native Google Picker, generate live app color schemes from Drive ideas, and export account backups (always behind explicit user confirmation dialogs).
- **Google Forms Bank Engine**: Create live Google Forms for `+1 XP Friend Vouches`, `P2P Loan Intake`, `Private Asset Verification`, and `Dispute Evidence`, then sync live responses.
- **Editable Layered SVG Card Studio**: Generate or customize multi-layer `<g>` vector Social Score cards sanitized with **DOMPurify**—toggle layers, reorder depth, edit `<text>` copy live, restyle colors, and download `.svg`.
- **AI Intelligence & Playable World (`src/components/AiHubView.tsx`)**:
  - **Document & File Analyzer (`gemini-4-hydrogen`)**: Upload `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.csv`, or images for summaries, structured extraction, XP impact recommendations, and Q&A.
  - **Deep Research Agent (`deep-research-preview-04-2026`)**: Background web research with live progress steps and cited reports.
  - **Playable Halo World**: Interactive HTML5 Canvas financial district ("Halo Reserve Plaza") steered with WASD/Arrow keys or text commands to explore your live account kiosks.
- **Floating Multi-Turn Halo AI Advisor (`src/components/HaloAdvisorDrawer.tsx`)**: Switch between **Gemini 4 Flash** (`gemini-4-hydrogen`) and **3.5 Flash Lite** (`gemini-3.5-flash-lite`) with persistent conversation history.

---

## 5-Minute Local Setup

### Prerequisites
- **Node.js 20+** (tested on Node v22)
- A **Gemini API Key** (from [Google AI Studio](https://aistudio.google.com/apikey))
- Optional: A **Firebase project** with Firestore and Google Auth enabled (pre-wired in `firebase-applet-config.json` for AI Studio deployments)

### Step 1: Clone & Install Dependencies
```bash
git clone <your-repo-url>
cd halo-reserve
npm install
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env` and fill in your server-side Gemini API key:
```bash
cp .env.example .env
```
```env
GEMINI_API_KEY="your_gemini_api_key_here"
APP_URL="http://localhost:3000"
PORT=3000
```
> **Security Note**: `GEMINI_API_KEY` is read strictly on the Express backend (`server.ts`) and is never exposed to the browser bundle.

### Step 3: Run Unit Tests & Security Rules Verification
```bash
# Run deterministic XP, Social Score, Cosine Similarity, and Post-Quantum Vault unit tests
npx --yes tsx --test src/engine/haloEngine.test.ts

# Run Firestore Security Rules static & blueprint tests + ESLint security rules check
npx eslint firestore.rules
npx --yes tsx --test firestore.rules.test.ts
```

### Step 4: Start the Development Server
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser.

---

## Firebase & Google Workspace Setup

1. **Firebase Config**: `firebase-applet-config.json` connects Firebase Auth and Cloud Firestore (`ai-studio-haloreserve-...`).
2. **Firestore Security Rules (`firestore.rules`)**:
   - Default-deny catch-all at root.
   - Owner-isolated collections under `/users/{userId}`:
     - `/users/{userId}` (`UserProfile`)
     - `/users/{userId}/accounts/{accountId}` (`AccountLedgerSnapshot`)
     - `/users/{userId}/socialProfiles/{profileId}` (`SocialProfileLink`)
     - `/users/{userId}/designThemes/{themeId}` (`DesignTheme`)
     - `/users/{userId}/bankForms/{formDocId}` (`BankFormLink`)
     - `/users/{userId}/driveVaultItems/{itemId}` (`DriveVaultItem`)
   - Enforces verified email (`email_verified == true`), strict field whitelisting (`hasAll`/`hasOnly`), server timestamps (`request.time`), regex ID/hex-color validation, and immutable creation fields.
   - Deploy rules via Firebase CLI if hosting externally:
     ```bash
     firebase deploy --only firestore:rules
     ```
3. **Google Workspace OAuth Scopes**:
   - Drive, Google Picker, and Google Forms run strictly client-side using the short-lived in-memory OAuth access token returned by Google Sign-In (`src/lib/firebase.ts`). Access tokens are never written to `localStorage` or `sessionStorage`.

---

## Backend API Reference (`server.ts`)

| Endpoint | Method | Model / API | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Express | Service health check |
| `/api/ai/chat` | `POST` | `gemini-4-hydrogen` / `gemini-3.5-flash-lite` | Multi-turn Halo AI Advisor chatbot |
| `/api/ai/decide` | `POST` | `gemini-decision-1` (`v1beta` Decisions API) | Calibrated yes/no (`noul`), routing (`choice`), and rubric (`score`) |
| `/api/ai/embed-match` | `POST` | `gemini-embedding-2` | Semantic peer, loan & escrow cosine similarity matching |
| `/api/ai/analyze-doc` | `POST` | `gemini-4-hydrogen` | Multimodal analysis & Q&A for `.pdf`, `.docx`, `.xlsx`, `.pptx`, images |
| `/api/ai/svg-layers` | `POST` | `gemini-4-hydrogen` | Multi-layer `<g>` SVG Social Score card generation |
| `/api/ai/design-ideas` | `POST` | `gemini-4-hydrogen` | Drive moodboard -> live fintech color schemes & layout presets |
| `/api/ai/deep-research` | `POST` | `deep-research-preview-04-2026` | Launch background autonomous web research |
| `/api/ai/deep-research/:id` | `GET` | `deep-research-preview-04-2026` | Poll live research steps and full cited report |
| `/api/ai/knowledge-check` | `POST` | `gemini-4-hydrogen` | 3-question anti-cheat credential verification check |
| `/api/ai/arbitrate` | `POST` | `gemini-4-hydrogen` | AI Judge review for challenged `-1 XP` disputes |

---

## Production Build & Cloud Run Deployment

```bash
npm run build
NODE_ENV=production npm start
```
The production server serves the compiled Vite SPA from `dist/` alongside all `/api/*` endpoints on `PORT` (default `3000`).

---

## Project Structure

```text
├── server.ts                            # Express server + Gemini v1 & v1beta API routes
├── firestore.rules                      # Hardened owner-isolated Firestore Security Rules
├── firebase-blueprint.json              # Canonical Firestore entity & collection schema
├── firestore.rules.test.ts              # Static security & blueprint synchronicity test suite
├── src/
│   ├── App.tsx                          # Main shell, Firebase Auth/Firestore sync, theme switcher
│   ├── types/halo.ts                    # Complete TypeScript domain types
│   ├── data/seedState.ts                # Deterministic initial state with 6 social networks
│   ├── engine/
│   │   ├── haloEngine.ts                # 1–10,000 XP math, Social Score simulator, cosine similarity
│   │   ├── haloEngine.test.ts           # Unit test suite (node:test)
│   │   └── pqcVault.ts                  # Client-side ML-KEM-1024 + ML-DSA-87 hybrid cryptography
│   ├── lib/
│   │   ├── firebase.ts                  # Firebase Auth, Firestore CRUD, in-memory Workspace token
│   │   └── workspaceApi.ts              # Google Drive v3, Google Picker & Google Forms v1 clients
│   └── components/
│       ├── HomeDashboardView.tsx        # Metallic card, XP growth chart, 5-pillar breakdown
│       ├── PeerGraphView.tsx            # Social Score Command Center (Platforms, Simulator, Judge, Match)
│       ├── WorkspaceStudioView.tsx      # Themes, Drive, Picker, Editable SVG Studio & Forms Engine
│       ├── AiHubView.tsx                # Doc Analyzer, Deep Research Agent & Playable Halo World
│       ├── HaloAdvisorDrawer.tsx        # Floating multi-turn Gemini chatbot drawer
│       ├── HiddenVaultView.tsx          # Private balance vault, global FX & ZK solvency proofs
│       ├── GigPayView.tsx               # $0 instant gig cashout & FBO lock underwriting
│       ├── CreditRwaView.tsx            # P2P lending, yield pool, private RWA & escrow
│       ├── BlueprintView.tsx            # 5-year valuation simulator & architecture blueprint
│       └── FirestoreErrorBoundary.tsx   # React ErrorBoundary for Firestore resilience
```

## License
Apache-2.0
