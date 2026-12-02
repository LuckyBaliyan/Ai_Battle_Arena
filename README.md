# ⚔️ AI Battle Arena

> **A multi-model framework for generating, evaluating, and comparing LLM-generated solutions.**

AI Battle Arena is being developed as both a working AI application and a foundation for a final-year Software Engineering research project.

**Research title:** `AI-Based Framework for Comparative Evaluation of Large Language Model Generated Solutions`

## 🟢 Current Development Status

```text
                    AI BATTLE ARENA
                           │
              ┌────────────┴────────────┐
              │                         │
          MODEL LAYER               GRAPH LAYER
              │                         │
     ┌─────┬──┴──┬──────┐       ┌───────┼────────┐
     │     │     │      │       │       │        │
   Groq Cohere Gemini OpenRouter Standard Reasoning Coding
     │     │     │      │       │       │        │
     └─────┴─────┴──────┘       │       │        │
              │                 │       │        │
              └──────────────►  │       │        │
                                ▼       ▼        ▼
                              LIVE    LIVE    RESEARCH
                              NOW     NOW       CORE
```

### Status Legend

| Symbol | Meaning |
|---|---|
| 🟢 | Working / implemented |
| 🟡 | In active development |
| ⚪ | Planned |
| 🔬 | Research-focused |
| ⚡ | Performance / infrastructure |

### Current Snapshot

- 🟢 Multi-model abstraction (`ModelPlugin`)
- 🟢 Centralized `ModelRegistry` (7 registered models across 4 providers)
- 🟢 Modular Express backend (`/api/battle`, `/api/llms`, `/api/runs`, `/health`)
- 🟢 Standard Mode graph (parallel solvers + qualitative AI judge)
- 🟢 Reasoning Mode graph (5-stage structured reasoning + multi-dimensional AI judge)
- 🟢 Tavily web-search tool (`searchInternetTool`)
- 🟢 Tool calling across Groq, Cohere, Gemini, and OpenRouter plugins
- 🟢 SSE real-time progress events with client-abort handling (`AbortController`)
- 🟢 Execution timing & end-to-end latency telemetry
- 🟢 MongoDB persistence (`BattleRun` schema in `battle_runs` collection)
- 🟢 Position-swap pair linking (`swapGroupId` / `positionSwapped`)
- 🟢 Research analytics pipeline (`modelMatrix`, `positionBias`, `verbosityStats`, `scenarioStability`)
- 🟡 Coding Mode (`codingEval` DB schema ready, graph & executor pending)
- 🟡 Auth module scaffolding (`modules/auth/`)
- 🔬 Objective code evaluation & sandboxed execution
- ⚪ Automated benchmark runner & statistical paper analysis

# 🧠 Current Backend Architecture

```text
                         ┌─────────────────┐
                         │      USER       │
                         └────────┬────────┘
                                  │
                                  ▼
                         ┌─────────────────┐
                         │   FRONTEND UI   │
                         └────────┬────────┘
                                  │
                    ┌─────────────┼─────────────┐
                    ▼             ▼             ▼
          ┌──────────────┐ ┌────────────┐ ┌──────────────┐
          │ /api/battle  │ │ /api/llms  │ │  /api/runs   │
          │ /invoke(SSE) │ │  (GET)     │ │ (CRUD+Stats) │
          └──────┬───────┘ └─────┬──────┘ └──────┬───────┘
                 │               │               │
                 ▼               │               ▼
        ┌─────────────────┐      │      ┌─────────────────┐
        │ BattleController│      │      │ RunsController  │
        │ (+AbortControl) │      │      │ (Aggregation)   │
        └────────┬────────┘      │      └────────┬────────┘
                 │               │               │
         ┌───────┴───────┐       │               │
         ▼               ▼       │               │
   ┌──────────┐    ┌───────────┐ │               │
   │ STANDARD │    │ REASONING │ │               │
   │  GRAPH   │    │   GRAPH   │ │               │
   └────┬─────┘    └─────┬─────┘ │               │
        │                │       │               │
        └────────┬───────┴───────┘               │
                 ▼                               │
        ┌─────────────────┐                      │
        │  MODEL REGISTRY │                      │
        └────────┬────────┘                      │
                 │                               │
   ┌────────┬────┴───┬──────────┐                │
   ▼        ▼        ▼          ▼                │
┌──────┐ ┌──────┐ ┌──────┐ ┌──────────┐          │
│ Groq │ │Cohere│ │Gemini│ │OpenRouter│          │
└──────┘ └──────┘ └──────┘ └──────────┘          │
                 │                               │
                 ▼                               │
        ┌─────────────────┐                      │
        │  AI EVALUATION  │                      │
        │      JUDGE      │                      │
        └────────┬────────┘                      │
                 │                               │
                 ▼                               ▼
        ┌─────────────────┐             ┌─────────────────┐
        │TelemetryService │────────────►│    MongoDB      │
        │ (saveBattleRun) │             │  (battle_runs)  │
        └─────────────────┘             └─────────────────┘
```

### Backend Directory Structure (`backend/src/`)

```text
backend/
├── server.ts                         # Connects MongoDB & starts Express on port 3000
└── src/
    ├── app.ts                        # Express app, CORS, /health, and /api/* routers
    ├── config/
    │   ├── config.ts                 # Environment variables & model config
    │   └── db.ts                     # Mongoose connection helper (connectDB)
    ├── models/
    │   ├── classes/
    │   │   └── model.registry.ts     # Centralized ModelRegistry (7 models)
    │   ├── db/
    │   │   └── battleRun.model.ts    # Mongoose BattleRun schema & indexes
    │   ├── llm/                      # Provider plugins (Groq, Cohere, Gemini, OpenRouter, DeepSeek, Mistral)
    │   └── types/                    # ModelPlugin & BattleRun TypeScript types
    ├── modules/
    │   ├── auth/                     # Auth module scaffolding
    │   ├── battles/                  # POST /api/battle/invoke (SSE battle runner)
    │   ├── llms/                     # GET /api/llms (registered models list)
    │   └── runs/                     # GET/DELETE /api/runs & GET /api/runs/analytics
    ├── services/
    │   ├── graphs/
    │   │   ├── standardGraph.ai.service.ts
    │   │   └── reasoningGraph.ai.service.ts
    │   ├── telemetry.service.ts      # Persists battle runs & resolves swap pairs
    │   └── webScrap.service.ts
    └── tools/
        └── search.tool.ts            # Tavily web search tool
```

# 🔌 REST & SSE API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Health check (`{ status: "ok" }`) |
| `GET` | `/api/llms` | List all registered models, providers, and capabilities |
| `POST` | `/api/battle/invoke` | Run a `standard` or `reasoning` battle over SSE and persist telemetry |
| `GET` | `/api/runs` | Paginated battle run history (filterable by `mode`, `isBenchmark`, `model_1`, `model_2`, `scenarioId`) |
| `GET` | `/api/runs/analytics` | Aggregated research analytics (`modelMatrix`, `positionBias`, `verbosityStats`, `scenarioStability`) |
| `GET` | `/api/runs/:id` | Fetch a single battle run by MongoDB ObjectId |
| `DELETE` | `/api/runs/:id` | Delete a battle run by MongoDB ObjectId |

> **Request body for `POST /api/battle/invoke`:** accepts `input`, `model1`, `model2`, `mode` (`"standard"` | `"reasoning"`), and optional experiment metadata (`scenarioId`, `category`, `isBenchmark`, `swapGroupId`, `positionSwapped`).

# ⚡ Battle Modes — Standard & Reasoning (Both Live)

## 1. Standard Mode (`standardGraph.ai.service.ts`)

```text
USER QUESTION
     │
     ▼
┌─────────────────┐
│ Standard Graph  │
└────────┬────────┘
         │
         ├──────────────────┐
         ▼                  ▼
    ┌─────────┐        ┌─────────┐
    │ Solver 1│        │ Solver 2│
    └────┬────┘        └────┬────┘
         │                  │
         └────────┬─────────┘
                  ▼
             ┌────────┐
             │  JUDGE │
             └────┬───┘
                  ▼
        ┌──────────────────┐
        │ Scores + Winner  │
        └──────────────────┘
```

The two solver branches execute concurrently before the judge evaluates both responses with scores (`solution_1_score`, `solution_2_score`), per-solution reasoning, response character lengths, and a `winner`.

## 2. Reasoning Mode (`reasoningGraph.ai.service.ts`)

Reasoning Mode enforces a structured 5-stage reasoning artifact for both solvers before a multi-dimensional judge evaluates them:

```text
Solver Artifact (per model)          Reasoning Judge (0–10 per dimension)
├── understanding                    ├── correctness
├── approach                         ├── reasoning_quality
├── reasoning                        ├── verification_quality
├── verification                     ├── completeness
└── final_answer                     └── overall_score + winner + verdict
```

# 📡 Real-Time Streaming Architecture

Today's SSE implementation separates **graph state** from **live progress events**, with disconnect cancellation via `AbortController` in `battle.controller.ts`.

```text
                    LangGraph
                       │
              ┌────────┴────────┐
              │                 │
         return {...}       writer({...})
              │                 │
              ▼                 ▼
          UPDATES             CUSTOM
              │                 │
              └────────┬────────┘
                       ▼
                 graph.stream()
                       │
                       ▼
               BattleController
           (onEvent + AbortSignal)
                       │
                       ▼
                  Express SSE
                       │
                       ▼
                    Browser
```

Graph nodes use `getWriter()` to emit transient lifecycle events into LangGraph's `custom` stream while streaming `streamMode: ["updates", "custom"]`. If the client disconnects mid-battle, `AbortController` aborts execution and skips saving incomplete telemetry to MongoDB.

# 📣 Current Event Lifecycle

### Standard Mode Events
```text
battle_started → solver_started (×2) → solver_completed (×2) → judge_started → judge_completed → battle_completed → done
```

### Reasoning Mode Events
```text
reasoning_solver_started (×2) → reasoning_solver_completed (×2) → reasoning_judge_started → reasoning_judge_completed → done
```

> The final `done` event emitted by `battle.controller.ts` includes `{ success: true, runId, data }`, or an `error` event if execution fails.

# 🔧 Model Layer

```text
                        ModelPlugin
                            │
        ┌────────────┬──────┴──────┬────────────┐
        ▼            ▼             ▼            ▼
   GroqPlugin   CoherePlugin  GeminiPlugin  OpenRouterPlugin
        │            │             │            │
        ▼            ▼             ▼            ▼
      Groq         Cohere        Google     OpenRouter
```

The `ModelPlugin` abstraction exposes common capabilities such as `generate()`, `generateStructured()`, tool calling, structured output, streaming, vision, and reasoning metadata. Additional plugin implementations (`DeepSeekPlugin`, `MistralPlugin`) also exist under `src/models/llm/` for future registration.

# 🤖 Current Model Registry (`model.registry.ts`)

| ID | Display Name | Provider | Config / Notes |
|---|---|---|---|
| `groq-gpt-oss-20b` | GPT-OSS 20B | Groq | Fighter (`GROQ_FIGHTER_MODEL`, default `openai/gpt-oss-20b`) |
| `groq-gpt-oss-120b` | GPT-OSS 120B | Groq | Default Judge (`GROQ_JUDGE_MODEL`, default `openai/gpt-oss-120b`) |
| `cohere` | Cohere | Cohere | Fighter (`COHERE_API_KEY`) |
| `gemini` | Gemini | Google | Fighter (`GEMINI_API_KEY`, `GEMINI_MODEL`) |
| `openrouter-model-1` | `OPENROUTER_MODEL_1_NAME` | OpenRouter | Dynamic slot 1 (`OPENROUTER_MODEL_1`) |
| `openrouter-model-2` | `OPENROUTER_MODEL_2_NAME` | OpenRouter | Dynamic slot 2 (`OPENROUTER_MODEL_2`) |
| `openrouter-model-3` | `OPENROUTER_MODEL_3_NAME` | OpenRouter | Dynamic slot 3 (`OPENROUTER_MODEL_3`) |

# 🗄️ Persistence & Research Analytics

Completed battles are automatically saved to MongoDB (`battle_runs` collection) via `telemetry.service.ts` and `battleRun.model.ts`:

- **Run Metadata:** `mode`, `scenarioId`, `category`, `isBenchmark`, `swapGroupId`, `positionSwapped` (automatically links swapped model-order pairs to the same `swapGroupId`).
- **Timing Telemetry:** `generationTimeMs` (`solution_1`, `solution_2`), `judgeTimeMs`, `totalTimeMs`, `observedEndToEndTiming`, and `timingNote`.
- **Mode-Specific Evaluations:** `standardEval`, `reasoningEval`, and schema support for `codingEval`.

`GET /api/runs/analytics` executes a MongoDB `$facet` aggregation pipeline returning:

| Metric Group | Description |
|---|---|
| `modelMatrix` | Per-model matches, wins, win rate, average score, average generation time, and average total time (supports `?model=` filter) |
| `positionBias` | Paired swap groups, consistent vs. flipped winner pairs, and position-bias `flipRate` |
| `verbosityStats` | Average character lengths for winning vs. losing responses in Standard Mode |
| `scenarioStability` | Consistency rate across repeated runs of the same `scenarioId` |

# 🌐 Web Search / Tool Calling

```text
LLM
 │
 │ requests searchInternet
 ▼
searchInternetTool
 │
 ▼
executeSearchTool()
 │
 ▼
Tavily
 │
 ▼
Search Results
 │
 ▼
LLM final response
```

The search tool is intended for latest, current, recent, and time-sensitive questions. Search result content is trimmed before being returned to the model to reduce unnecessary context.

# 🦙 OpenRouter Tool Loop

```text
OpenRouter Model
 │
 ├── normal response ───────────────► return
 │
 └── tool call
       │
       ▼
   parse arguments
       │
       ▼
   Tavily search
       │
       ▼
   search results
       │
       ▼
   fresh final prompt
       │
       ▼
   final answer
```

The final request is sent without tools after search execution so the model can synthesize the retrieved information instead of repeatedly requesting the same tool.

# 🧑‍⚖️ AI Judge

```text
GPT-OSS 120B (groq-gpt-oss-120b)
      │
      ▼
Compare Solution 1 + Solution 2
      │
      ├── Standard Mode ──► Scores + Per-Solution Reasoning + Winner
      │
      └── Reasoning Mode ─► 5-Dimension Scores (0–10) + Winner + Verdict
```

Standard Mode evaluates general qualitative quality, while Reasoning Mode scores `correctness`, `reasoning_quality`, `verification_quality`, `completeness`, and `overall_score`. Coding Mode is planned to add objective execution evidence alongside AI judgment.

# ⏱️ Performance

One development benchmark observed end-to-end battle latency around **17–18 seconds**, compared with an earlier observed run around **60 seconds**.

```text
Earlier observed
██████████████████████████████████████████████████ ~60s

Current observed
██████████████ ~17–18s
```

The change came from multiple engineering improvements, especially parallel solver execution, tool/search optimization, search-result trimming, model/tool-call fixes, and structured judging.

> Every persisted `BattleRun` records `observedEndToEndTiming: true` with a `timingNote` clarifying that timings reflect observed end-to-end API/tool latency (including rate limits, network delays, or retries) rather than denoised runtime.

# 🔬 Research Architecture

```text
              AI SOLVERS
             /     |     \
            /      |      \
        Model A  Model B  Model C
            \      |      /
             \     |     /
              ▼    ▼    ▼
          GENERATED SOLUTIONS
                  │
       ┌──────────┴──────────┐
       │                     │
       ▼                     ▼
 AI QUALITATIVE JUDGE    OBJECTIVE EXECUTION
       │                     │
       │                 ┌───┼───────────┐
       │                 ▼   ▼           ▼
       │               Tests Runtime   Memory
       │                 │
       │                 ▼
       │             Pass / Fail
       │
       └──────────┬──────────┘
                  ▼
          COMPARATIVE ANALYSIS
```

The research design deliberately separates AI-based qualitative assessment from objective execution-based evidence.

# 💻 Coding Mode — Research Core

```text
Problem
  │
  ├──────────────┐
  ▼              ▼
AI Solvers    Test Generator
  │              │
  ▼              ▼
Solutions      Test Cases
  │              │
  │         ┌────┴─────┐
  │         ▼          ▼
  │       Oracle     Executor
  │         │          │
  └─────────┴────┬─────┘
                 ▼
          Objective Results
                 │
                 ▼
        AI + Execution Judge
                 │
                 ▼
        Comparative Evaluation
```

Planned objective measurements:

- Public test pass rate
- Hidden test pass rate
- Edge-case performance
- Stress-test behavior
- Runtime
- Memory usage
- Compilation/runtime failures
- Failure type
- Robustness

# 🗺️ Development Roadmap

```text
                         NOW
                          │
                          ▼
                 ┌────────────────┐
                 │ Standard Mode  │
                 │     🟢 LIVE    │
                 └───────┬────────┘
                         │
                         ▼
                 ┌────────────────┐
                 │ Reasoning Mode │
                 │     🟢 LIVE    │
                 └───────┬────────┘
                         │
                         ▼
                 ┌────────────────┐
                 │  DB Telemetry  │
                 │  & Analytics   │
                 │     🟢 LIVE    │
                 └───────┬────────┘
                         │
                         ▼
                 ┌────────────────┐
                 │  Coding Mode   │
                 │   🔬 NEXT      │
                 └───────┬────────┘
                         │
             ┌───────────┼───────────┐
             ▼           ▼           ▼
          Tests        Oracle     Executor
             │           │           │
             └───────────┼───────────┘
                         ▼
                  Objective Metrics
                         │
                         ▼
                  Experiment Engine
                         │
                         ▼
                    Research Data
                         │
                         ▼
                       PAPER
```

# 📊 Progress Map

```text
Architecture              ████████████████████  🟢
Model abstraction         ████████████████████  🟢
Model registry            ████████████████████  🟢
Standard graph            ████████████████████  🟢
Reasoning mode            ████████████████████  🟢
Parallel execution        ████████████████████  🟢
Web search & tool calling ████████████████████  🟢
AI judging                ████████████████████  🟢
SSE streaming + abort     ████████████████████  🟢
MongoDB persistence       ████████████████████  🟢
Research analytics API    ████████████████████  🟢
Coding mode               ███░░░░░░░░░░░░░░░░░  🟡
Objective execution       ░░░░░░░░░░░░░░░░░░░░  ⚪
Benchmarking runner       ░░░░░░░░░░░░░░░░░░░░  ⚪
Paper experiments         ░░░░░░░░░░░░░░░░░░░░  ⚪
```

# ⚠️ Not Implemented Yet

- ❌ Coding Mode graph (`codingGraph`)
- ❌ Coding test-case generation
- ❌ Oracle/reference execution pipeline
- ❌ Sandboxed code executor
- ❌ Runtime/memory measurement pipeline
- ❌ Hidden test evaluation
- ❌ Automated benchmark runner
- ❌ Authentication (`modules/auth/` routes/controllers)
- ❌ Statistical research-paper analysis & final experiments

# 🚀 Running the Backend Locally

1. Navigate to `backend/` and install dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Configure `backend/.env` with your MongoDB URI (`DATABASE_URL`) and provider API keys (`GROQ_API_KEY`, `COHERE_API_KEY`, `GEMINI_API_KEY`, `OPEN_ROUTER_API_KEY`, `TAVLY_API_KEY`, plus optional `OPENROUTER_MODEL_1..3` and `OPENROUTER_MODEL_1_NAME..3_NAME`).
3. Start the development server (runs on `http://localhost:3000`):
   ```bash
   npm run dev
   ```

# ⭐ Current Status

```text
┌───────────────────────────────────────────────┐
│                                               │
│       AI BATTLE ARENA                         │
│                                               │
│       STANDARD MODE        🟢 LIVE            │
│       REASONING MODE       🟢 LIVE            │
│       SSE STREAMING        🟢 LIVE            │
│       TOOL CALLING         🟢 LIVE            │
│       AI JUDGE             🟢 LIVE            │
│       MODEL REGISTRY       🟢 LIVE            │
│       MONGODB TELEMETRY    🟢 LIVE            │
│       ANALYTICS PIPELINE   🟢 LIVE            │
│                                               │
│       CODING MODE          🟡 NEXT            │
│       OBJECTIVE EXECUTOR   🔬 RESEARCH CORE   │
│                                               │
│       STATUS: ACTIVE DEVELOPMENT              │
│                                               │
└───────────────────────────────────────────────┘
```

*Last updated: December 2026*
