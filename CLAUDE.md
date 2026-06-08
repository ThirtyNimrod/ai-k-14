# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

AgentMirror is a self-improving meta-agent evaluation system. It watches AI agents work, diagnoses why they fail, generates prompt improvements, A/B tests them, and decides whether to keep them — in an automated loop.

The project is in early setup. Docs are written; code scaffolding has not been committed yet. See `docs/project.md` for the full architecture reference.

## Commands

These are the intended commands once scaffolding is committed (see `CONTRIBUTING.md` for full setup):

```bash
# Backend
cd backend
python -m venv .venv && .venv\Scripts\activate   # Windows
pip install -r requirements.txt
uvicorn api.main:app --reload                     # dev server at :8000
pytest                                            # all tests
pytest tests/test_observer.py                     # single test file

# Frontend
cd frontend
npm install
npm run dev                                       # dev server at :5173
npm test
```

Environment: create `backend/.env` with `ANTHROPIC_API_KEY=...`. The SQLite DB lives at `backend/registry/agentmirror.db` (gitignored).

## Architecture

The system has two layers:

**Object-level layer** (`backend/agents/object_level/`) — pluggable test agents that run against task suites and emit execution traces. v1 ships Agent A1 (ReAct multi-hop Q&A) and Agent A2 (tool-use lookup). The `TaskRunner` (`backend/tasks/runner.py`) executes any object-level agent and returns structured traces conforming to `contracts/trace_schema.json`.

**Meta-level layer** (`backend/agents/meta/`) — five agents that form the improvement loop:
1. `observer.py` — classifies execution traces into failure types using the taxonomy in `contracts/failure_taxonomy.md`
2. `diagnostician.py` — reasons over the failure distribution to produce a causal hypothesis and `suggested_intervention_type`
3. `experimenter.py` — generates 2–3 prompt variants using mutation operators (`contracts/mutation_operators.md`), then A/B tests them via `TaskRunner`
4. `governor.py` — accepts or rejects changes using improvement threshold (≥10%), regression guard (≤5% degradation elsewhere), and statistical significance; commits accepted configs to the Registry
5. `narrator.py` — produces a human-readable improvement report from the final `MetaLoopState`

**Orchestration** (`backend/graph/meta_loop.py`) — a LangGraph `StateGraph` with `MetaLoopState` (TypedDict) as shared state. The conditional edge from `govern` loops back to `run_agents` on rejection, exits to `narrate` on acceptance or after 5 iterations. The public entrypoint is `run_loop(agent_id: str) -> MetaLoopState`.

**Registry** (`backend/registry/`) — SQLite-backed version store for agent configs. `AgentRegistry` tracks every accepted prompt version with diffs. `PerformanceStore` tracks pass rates and failure breakdowns per version. These power the dashboard's version history and diff viewer.

**API** (`backend/api/main.py`) — FastAPI. Key endpoints: `POST /loop/start`, `GET /loop/{run_id}/stream` (SSE for live loop progress), `GET /agents/{agent_id}/history`, `GET /agents/{agent_id}/diff`, `GET /agents/{agent_id}/performance`.

**Dashboard** (`frontend/src/`) — React + TypeScript + Vite + Tailwind. Two views: `AgentPerformance` (line chart of pass rate per version, radar chart of failure mode breakdown, version history panel) and `PromptDiff` (side-by-side diff viewer, Narrator report in rendered markdown). Recharts for charts, `react-diff-viewer` for diffs.

## Contracts

`contracts/` holds the shared schemas that all four engineers build against. **Do not change these files without team agreement** — they are the interfaces between independently developed components:

| File | Defines |
|------|---------|
| `trace_schema.json` | TaskRunner output format |
| `agent_config_schema.json` | Versioned agent config stored in Registry |
| `task_schema.json` | Task suite item format |
| `failure_taxonomy.md` | 5 failure types with severities — used by Observer and Narrator |
| `mutation_operators.md` | Allowed prompt change operators for Experimenter (v1: prompt-only) |
| `api_spec.yaml` | OpenAPI spec for FastAPI ↔ React |

## v1 Scope Constraints

These are hard limits — do not implement beyond them without team discussion:

- Experimenter makes **prompt-only changes** (no tool modifications, no graph changes)
- **2 object-level test agents** in v1 (A1 and A2)
- **SQLite** for the Registry (no external database)
- **Maximum 5 loop iterations** before the loop exits to narrate regardless of outcome
- Held-out task subset for A/B testing is the **last 4 tasks per suite** — never expose these to the Diagnostician

## Team Ownership

| Area | Owner | Doc |
|------|-------|-----|
| `backend/agents/object_level/`, `backend/graph/`, `backend/tasks/`, Observer | Shipra | `docs/shipra.md` |
| Failure taxonomy, Diagnostician, Experimenter | Pratishtha | `docs/pratishtha.md` |
| Governor, `backend/registry/` | Ashita | `docs/ashita.md` |
| Narrator, `backend/api/`, `frontend/` | Divya | `docs/divya.md` |

When modifying a component, check the relevant person's doc for the intended interface before changing behaviour that other components depend on.

## Git Conventions

Branches: `yourname/brief-description`. Never push to `main` directly.
Commits: conventional prefixes — `feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`.
PRs: include `closes #XX` to auto-move the GitHub Projects issue.
