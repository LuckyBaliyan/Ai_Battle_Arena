# ⚔️ REBUTTAL (AI Battle Arena)

> **A full-stack multi-model evaluation platform for running head-to-head LLM coding, reasoning, and standard battles with sandboxed verification, Elo ratings, and research analytics.**

![REBUTTAL](./client/public/ss/2.png)

AI Battle Arena pairs an Express + LangGraph + MongoDB backend (`backend/`) with a React + TypeScript + RTK Query frontend (`client/`).

---

### Leaderboard Ranking

![LEADERBOARD RANKS](./client/public/ss/1.png)

The Leaderboard ranks models across `Global` and `User` scopes using an execution-first **Elo rating system** (`backend/src/services/coding/codingElo.service.ts`), paired with `95%` confidence intervals and a **Pareto Frontier** view comparing performance against latency.

- **Starting Rating & Elo Update:** Every model enters at `1200` Elo (`INITIAL_CODING_ELO`). After each battle, expected score is calculated via `1 / (1 + 10^((R_opponent - R_model) / 400))` and updated as `R_new = R_old + K * (score - expected)` (rounded to 2 decimal places).
- **Dynamic K-Factor:** Rating volatility scales down as a model accumulates matches:
  - `K = 32` for `< 5` matches played
  - `K = 24` for `5–19` matches played
  - `K = 16` for `20+` matches played
- **Execution-First Match Scoring (Coding Mode):** Match outcomes (`1` win, `0.5` draw, `0` loss) prioritize verified sandbox results over judge preference:
  - **Composite Score:** `0.75 * effectivePassRate + 0.25 * edgeCasePassRate`.
  - **Integrity Penalty:** Solutions flagged with `suspiciousPass` have their effective `passRate` halved (`× 0.5`).
  - **Outcome Resolution:** A composite lead `> 0.05` decides the winner directly. If both pass all tests, a clean run beats a `suspiciousPass` run; if both pass `0` tests, the match is a draw (`0.5`); otherwise, the AI judge (`judgeWinner`) breaks close ties.
- **Pairwise Matrix, Filters & Pareto Frontier:** Filter by `All Modes | Coding | Standard | Reasoning`, `Benchmark only`, `Min matches`, and `Provider`, inspect `N × N` head-to-head win rates and Elo differentials, or switch to **Pareto Frontier** to see which models sit on the optimal score-vs-latency frontier.

---

## 🟢 Current Project Snapshot

- **Auth & Session Flow (`client/` + `backend/`):**
  - Authentication is required to access the application (`/analytics` and `/leaderboard` redirect unauthenticated users to `/auth`).
  - JWT authentication via HTTP-only cookies (`cookie-parser`) and `Authorization: Bearer <token>` fallback, persisted across page refreshes.
  - `100vh` split-screen Auth Page (`/auth`) locked to Light Mode with `BorderBeam` card swapping between `Sign In` and `Register`.
- **Analytics Dashboard (`/analytics`):**
  - Light & Dark theme support using unified CSS design tokens (`Roobert` headings, `Open Sans` body, `JetBrains Mono` / `tabular-nums` metrics).
  - `User` vs. `Global` scope toggle and `Benchmark runs only` filter (`includeNonBenchmark`).
  - **User Scope:** 52-week `Coding Activity` contribution heatmap with full-year future-day empty cells.
  - **Global Scope:** 50/50 split **Mode & Outcome Breakdown** card (`Mode Coverage` donut + `Mode & Outcome Inspector` with `All | Coding | Standard | Reasoning`, `Decisive Wins vs. Draws`, `Latency Breakdown`, and `Mode Evidence`).
  - 4 KPI summary cards, `Model Evaluation Trends` multi-line chart (with match counts), `Capability Footprint` 5-axis radar chart, `Pass vs. Edge-Case Rate` grouped bar chart, `Verbosity & Stability` dumbbell chart, `Evaluation Mix` donut chart, `Top 3 Models`, and `Recent Battles`.
  - Smooth scrolling via a global `useLenis` hook (`data-lenis-prevent` on nested scroll containers) and GSAP `gsap.context()` reveal animations.
- **Leaderboard (`/leaderboard`):**
  - `Global` / `User` scope toggle, mode filter tabs (`All Modes`, `Coding`, `Standard`, `Reasoning`), `Benchmark only`, `Min matches`, `Provider`, model search, and `Reset`.
  - 3-column highlight strip, mode-aware bar + 95% confidence interval chart, and zero-shake `Rankings` section with `Table` (Gold/Silver/Bronze top 3 ranks, hidden-scrollbar vertical scroll) and `Pareto Frontier` (electric-blue step-line, interactive popups on all markers, `On the frontier` rail), plus a slide-over `ModelInspectorDrawer`.
- **Automatic Provider SVG & Canonical Model System:**
  - `resolveModelProviderIcon` + `<ModelProviderBadge />` automatically resolves bundled provider SVGs (Groq, Google, Cohere, NVIDIA, LiquidAI, Particle AI, ERNIE, OpenRouter, etc.) with a deterministic monogram fallback.
  - `resolveModelName`, `mergeModelMatrix`, and `mergeCodingEloLeaderboard` normalize and merge duplicate `id`/`name` records via `/api/llms`.
- **Backend Evaluation & Telemetry (`backend/`):**
  - Centralized `ModelRegistry` with 9 registered models across Groq, Cohere, Google, and OpenRouter (`openrouter-model-1` through `openrouter-model-5`).
  - Three battle graphs: `Standard` and `Reasoning` (linked to authenticated `userId` via `optionalAuth`), plus `Coding` (sandbox execution, edge-case testing, leak/suspicious-pass audit, and Elo leaderboard/matrix).

---

## 🏗️ Architecture & Project Flow

```text
                         ┌────────────────────────┐
                         │   AUTHENTICATED USER   │
                         └───────────┬────────────┘
                                     │
                                     ▼
                ┌─────────────────────────────────────────┐
                │          FRONTEND (client/)             │
                │  React · TypeScript · RTK Query · Vite  │
                │  /auth  ──►  /analytics & /leaderboard  │
                └────────────────────┬────────────────────┘
                                     │  /api/* (Cookie + Bearer JWT)
                                     ▼
                ┌─────────────────────────────────────────┐
                │           BACKEND (backend/)            │
                │   Express 5 · cookie-parser · CORS      │
                └──────┬─────────────┬─────────────┬──────┘
                       │             │             │
            ┌──────────▼───┐   ┌─────▼─────┐  ┌────▼──────────┐
            │  /api/auth   │   │ /api/runs │  │ /api/battle   │
            │ register     │   │ /         │  │ /api/coding   │
            │ login/logout │   │ /analytics│  │ /api/coding-  │
            │ me           │   │ /:id      │  │   elo         │
            └──────────────┘   └─────┬─────┘  └────┬──────────┘
                                     │             │
                                     ▼             ▼
                            ┌────────────────────────────┐
                            │   MongoDB (battle_runs)    │
                            └────────────────────────────┘
```

---

## 🤖 Agentic Workflow, Battle Execution & LangGraph Architecture

All battle modes run on **LangGraph `StateGraph`** pipelines with **Server-Sent Events (SSE)** streaming, client-abort handling, and MongoDB telemetry persistence.

### 1. End-to-End Battle Execution Lifecycle

```text
  Client / Trigger
         │
         ├──► POST /api/battle/invoke (optionalAuth) ──► Standard or Reasoning Graph
         │         │
         │         ├── SSE stream: solver & judge node events (AbortController)
         │         └── On completion: saveBattleRunTelemetry() -> MongoDB (BattleRun + userId)
         │
         └──► POST /api/coding/stream (requireAuth) ───► Coding Graph
                   │
                   ├── createInitialCodingBattleRun() -> status: "streaming" + userId
                   ├── SSE stream: battle_started, solver/sandbox/judge events + 15s :ping
                   ├── On completion: finalizeCodingBattleRun() -> status: "completed"
                   └── afterCodingBattleCompleted() -> CodingElo rating sync
```

### 2. LangGraph Topologies Across All Three Modes

#### A. Standard Mode (`backend/src/services/graphs/standardGraph.ai.service.ts`)
Parallel dual-model generation with optional Tavily web-search tool calling (`search.tool.ts`), followed by a comparative AI judge.

```text
                    ┌─────────┐
                    │  START  │
                    └────┬────┘
                         │
            ┌────────────┴────────────┐
            ▼                         ▼
     ┌─────────────┐           ┌─────────────┐
     │   solver1   │           │   solver2   │   (Parallel + Tool Calling)
     └──────┬──────┘           └──────┬──────┘
            └────────────┬────────────┘
                         ▼
                  ┌─────────────┐
                  │    judge    │                (Scores 0-10, Reasoning, Winner)
                  └──────┬──────┘
                         ▼
                    ┌─────────┐
                    │   END   │
                    └─────────┘
```

#### B. Reasoning Mode (`backend/src/services/graphs/reasoningGraph.ai.service.ts`)
Enforces a structured 5-stage reasoning artifact (`understanding` → `approach` → `reasoning` → `verification` → `final_answer`) on both solvers before multi-dimensional evaluation.

```text
                    ┌─────────┐
                    │  START  │
                    └────┬────┘
                         │
            ┌────────────┴────────────┐
            ▼                         ▼
     ┌─────────────┐           ┌─────────────┐
     │   solver1   │           │   solver2   │   (5-Stage Structured Artifact)
     └──────┬──────┘           └──────┬──────┘
            └────────────┬────────────┘
                         ▼
                  ┌─────────────┐
                  │  evaluate   │                (Correctness, Reasoning, Verification,
                  └──────┬──────┘                 Completeness, Overall 0-10, Winner)
                         ▼
                    ┌─────────┐
                    │   END   │
                    └─────────┘
```

#### C. Coding Mode (`backend/src/services/graphs/codingGraph.ai.service.ts`)
Combines problem preparation, parallel code generation, sandboxed test-case & edge-case execution, anti-leak/suspicious-pass auditing, and evidence-grounded judging.

```text
                    ┌──────────────────┐
                    │      START       │
                    └────────┬─────────┘
                             ▼
                    ┌──────────────────┐
                    │  prepareProblem  │   (problemLoader: tests, edge cases, limits)
                    └────────┬─────────┘
                             │
                ┌────────────┴────────────┐
                ▼                         ▼
         ┌─────────────┐           ┌─────────────┐
         │   solver1   │           │   solver2   │   (Parallel Code Generation)
         └──────┬──────┘           └──────┬──────┘
                └────────────┬────────────┘
                             ▼
                  ┌─────────────────────┐
                  │   sandboxAndAudit   │  (sandBoxRunner + testAndAudit: passRate,
                  └──────────┬──────────┘   edgeCasePassRate, runtime, leak/suspicious flags)
                             ▼
                    ┌─────────────────┐
                    │      judge      │    (Evidence-grounded 0-10 Judge Score & Winner)
                    └────────┬────────┘
                             ▼
                    ┌─────────────────┐
                    │       END       │  ──► finalizeCodingBattleRun + CodingElo Sync
                    └─────────────────┘
```

---

## 📁 Repository Structure

```text
Ai_Battle_Arena/
├── backend/
│   ├── server.ts                         # Connects MongoDB & starts Express on port 3000
│   └── src/
│       ├── app.ts                        # Express app, CORS, cookie-parser, /health & /api/* routes
│       ├── config/                       # Env config (OPENROUTER_MODEL_1..5) & Mongoose DB connection
│       ├── middlewares/auth/             # requireAuth & optionalAuth (cookie + Bearer JWT)
│       ├── models/                       # ModelRegistry (9 models), LLM plugins, BattleRun/User/CodingElo
│       ├── modules/
│       │   ├── auth/                     # /api/auth (register, login, logout, me)
│       │   ├── battles/                  # /api/battle (optionalAuth -> userId telemetry)
│       │   ├── codingBattles/            # /api/coding & /api/coding-elo
│       │   ├── llms/                     # /api/llms
│       │   └── runs/                     # /api/runs & /api/runs/analytics
│       └── services/                     # Standard/Reasoning/Coding graphs, sandbox runner, Elo, audit
└── client/
    ├── index.html                        # Fonts (Roobert, Open Sans, JetBrains Mono) & app root
    ├── public/ss/1.png                   # Application preview screenshot
    ├── vite.config.ts                    # Tailwind CSS v4, @ alias, /api -> localhost:3000 proxy
    └── src/
        ├── App.tsx                       # Session bootstrap (/api/auth/me), global useLenis, protected routes
        ├── global.css                    # Light/Dark CSS tokens, scrollbar-gutter: stable, auth-horizon-bg
        ├── hooks/useLenis.ts             # Global Lenis smooth-scroll hook
        ├── lib/
        │   ├── modelResolver.ts          # Canonical model name resolver & duplicate metric merger
        │   ├── providerIconResolver.ts   # Automatic provider SVG & monogram fallback resolver
        │   ├── modeBreakdownAdapter.ts   # Global Mode & Outcome Breakdown telemetry adapter
        │   └── leaderboardAdapter.ts     # Leaderboard snapshot, CI95, & mode-aware adapter
        ├── store/                        # Redux store, RTK Query apiSlice, authSlice, themeSlice
        ├── types/analytics.types.ts      # Strict TypeScript contracts for auth, runs, & analytics
        ├── components/
        │   ├── ui/                       # shadcn/ui primitives (Card, Button, Avatar, Tabs, Table, etc.)
        │   ├── shared/                   # CodeArenaLogo, BorderBeam, ModelProviderBadge
        │   ├── analytics/                # Header, KPI strip, Heatmap, Mode Breakdown, Charts, Top 3 & Battles
        │   └── leaderboard/              # EloConfidenceChart, RankingsSection (Table/Pareto), ModelInspectorDrawer
        └── pages/
            ├── AuthPage.tsx              # 100vh Light-Mode split Sign In / Register page
            ├── AnalyticsDashboardPage.tsx# Aggregate User / Global analytics dashboard
            └── LeaderboardPage.tsx       # Mode-aware Leaderboard, Pareto Frontier, & Inspector
```

---

## 🔌 Key API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Health check (`{ status: "ok" }`) |
| `POST` | `/api/auth/register` | Register a user and set auth cookie + JWT |
| `POST` | `/api/auth/login` | Authenticate user and set auth cookie + JWT |
| `POST` | `/api/auth/logout` | Clear auth cookie |
| `GET` | `/api/auth/me` | Return authenticated user profile (`requireAuth`) |
| `GET` | `/api/llms` | List all registered models and capabilities |
| `POST` | `/api/battle/invoke` | Run `standard` or `reasoning` battles over SSE (`optionalAuth`) |
| `POST` | `/api/coding/*` | Run coding battles with sandbox test execution & audit |
| `GET` | `/api/coding-elo/*` | Fetch coding Elo leaderboard and head-to-head matrix |
| `GET` | `/api/runs` | Paginated battle runs (`scope=user\|global`, `limit`, `isBenchmark`) |
| `GET` | `/api/runs/analytics` | Aggregated analytics (`scope=user\|global`, `includeNonBenchmark`) |

---

## 🚀 Running Locally

### 1. Start the Backend (`http://localhost:3000`)
```bash
cd backend
npm install
npm run dev
```
Configure `backend/.env` with `DATABASE_URL`, `JWT_SECRET`, `COOKIE_NAME`, and your LLM provider API keys (`GROQ_API_KEY`, `COHERE_API_KEY`, `GEMINI_API_KEY`, `OPEN_ROUTER_API_KEY`, `TAVLY_API_KEY`, plus `OPENROUTER_MODEL_1..5` and `OPENROUTER_MODEL_1_NAME..5_NAME`).

### 2. Start the Frontend (`http://localhost:5173`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173/auth` to sign in or register, then explore `/analytics` and `/leaderboard`.

### 3. Build & Type-Check Frontend
```bash
cd client
npx tsc --noEmit
npm run build
```

---

*Last updated: December 2026*
