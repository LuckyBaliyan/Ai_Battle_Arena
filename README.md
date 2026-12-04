# ⚔️ AI Battle Arena

> **A full-stack multi-model evaluation platform for running head-to-head LLM coding, reasoning, and standard battles with sandboxed verification, Elo ratings, and research analytics.**

AI Battle Arena pairs an Express + LangGraph + MongoDB backend (`backend/`) with a React + TypeScript + RTK Query frontend (`client/`).

---

## 🟢 Current Project Snapshot

- **Auth & Session Flow (`client/` + `backend/`):**
  - JWT authentication via HTTP-only cookies (`cookie-parser`) and `Authorization: Bearer <token>` fallback, persisted across page refreshes.
  - `100vh` split-screen Auth Page (`/auth`) locked to Light Mode with `BorderBeam` card swapping between `Sign In` and `Register`, plus a `Browse Global Analytics` guest entry.
- **Analytics Dashboard (`/analytics`):**
  - Light & Dark theme support using unified CSS design tokens (`Roobert` headings, `Open Sans` body, `JetBrains Mono` tabular metrics).
  - `User` vs. `Global` scope toggle and `Benchmark runs only` filter (`includeNonBenchmark`).
  - 4 KPI summary cards, 52-week `Coding Activity` contribution heatmap (with `Global Arena Activity` fallback), `Model Evaluation Trends` multi-line chart, `Capability Footprint` 5-axis radar chart, `Pass vs. Edge-Case Rate` grouped bar chart, `Verbosity & Stability` dumbbell chart, `Evaluation Mix` donut chart, `Top 3 Models`, and `Recent Battles`.
  - Smooth scrolling via a global `useLenis` hook and GSAP `gsap.context()` chart/card reveal animations.
- **Backend Evaluation & Telemetry (`backend/`):**
  - Multi-provider `ModelRegistry` across Groq, Cohere, Gemini, and OpenRouter.
  - Three battle graphs: `Standard`, `Reasoning` (5-stage structured reasoning), and `Coding` (sandbox execution, edge-case testing, leak/suspicious-pass audit, and Elo leaderboard/matrix).
  - MongoDB persistence (`BattleRun` & `CodingElo` models) and `/api/runs/analytics` aggregation pipeline.

---

## 🏗️ Architecture & Project Flow

```text
                         ┌────────────────────────┐
                         │      USER / GUEST      │
                         └───────────┬────────────┘
                                     │
                                     ▼
                ┌─────────────────────────────────────────┐
                │          FRONTEND (client/)             │
                │  React · TypeScript · RTK Query · Vite  │
                │  /auth (Light Mode)  <->  /analytics    │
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

## 📁 Repository Structure

```text
Ai_Battle_Arena/
├── backend/
│   ├── server.ts                         # Connects MongoDB & starts Express on port 3000
│   └── src/
│       ├── app.ts                        # Express app, CORS, cookie-parser, /health & /api/* routes
│       ├── config/                       # Env config & Mongoose DB connection
│       ├── middlewares/auth/             # requireAuth & optionalAuth (cookie + Bearer JWT)
│       ├── models/                       # ModelRegistry, LLM plugins, BattleRun/User/CodingElo schemas
│       ├── modules/
│       │   ├── auth/                     # /api/auth (register, login, logout, me)
│       │   ├── battles/                  # /api/battle
│       │   ├── codingBattles/            # /api/coding & /api/coding-elo
│       │   ├── llms/                     # /api/llms
│       │   └── runs/                     # /api/runs & /api/runs/analytics
│       └── services/                     # Standard/Reasoning/Coding graphs, sandbox runner, Elo, audit
└── client/
    ├── index.html                        # Fonts (Roobert, Open Sans, JetBrains Mono) & app root
    ├── vite.config.ts                    # Tailwind CSS v4, @ alias, /api -> localhost:3000 proxy
    └── src/
        ├── App.tsx                       # Session bootstrap (/api/auth/me), global useLenis, routes
        ├── global.css                    # Light/Dark CSS tokens & auth-horizon-bg
        ├── hooks/useLenis.ts             # Global Lenis smooth-scroll hook
        ├── store/                        # Redux store, RTK Query apiSlice, authSlice, themeSlice
        ├── types/analytics.types.ts      # Strict TypeScript contracts for auth, runs, & analytics
        ├── components/
        │   ├── ui/                       # shadcn/ui primitives (Card, Button, Avatar, Tabs, Table, etc.)
        │   ├── shared/                   # CodeArenaLogo (AI Battle Arena) & BorderBeam
        │   └── analytics/                # Header, KPI strip, Heatmap, Charts, Top 3 & Recent Battles
        └── pages/
            ├── AuthPage.tsx              # 100vh Light-Mode split Sign In / Register page
            └── AnalyticsDashboardPage.tsx# Aggregate User / Global analytics dashboard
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
| `POST` | `/api/battle/invoke` | Run `standard` or `reasoning` battles over SSE |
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
Configure `backend/.env` with `DATABASE_URL`, `JWT_SECRET`, `COOKIE_NAME`, and your LLM provider API keys (`GROQ_API_KEY`, `COHERE_API_KEY`, `GEMINI_API_KEY`, `OPEN_ROUTER_API_KEY`, `TAVLY_API_KEY`).

### 2. Start the Frontend (`http://localhost:5173`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173/auth` to sign in or register, or `http://localhost:5173/analytics?scope=global` to browse public global analytics.

### 3. Build & Type-Check Frontend
```bash
cd client
npx tsc --noEmit
npm run build
```

---

*Last updated: December 2026*
