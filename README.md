# AgentMirror
### A Self-Improving Meta-Agent Evaluation System

> *"Yaar kuch banakar LinkedIn par daalte hain!"*

AgentMirror is a system that watches AI agents work, diagnoses why they fail, generates improvements, tests them, and decides whether to keep them — in a loop, without a human in the middle.

It is a **meta-agent**: an agent whose environment is other agents.

---

## What It Does

Most agent evaluation ends at "it failed." AgentMirror answers *why* it failed and then *fixes* it.

The system runs a target AI agent against a task suite, collects execution traces, and feeds those traces into a five-agent meta-loop:

1. **Observer** — classifies failures into a structured taxonomy
2. **Diagnostician** — generates causal hypotheses for why failures are occurring
3. **Experimenter** — produces prompt variants targeting the diagnosed failure and A/B tests them
4. **Governor** — accepts or rejects improvements using statistical thresholds and regression guards
5. **Narrator** — writes a human-readable report of what changed and why

When the loop exits, the target agent's prompt has been improved, the Registry holds a version history of every change, and a dashboard shows performance curves, failure breakdowns, and a diff of every prompt change.

---

## Team

| Name | Role | Owns |
|------|------|------|
| Shipra | Backend — Infrastructure & Observer | Object-level layer, LangGraph orchestration, Observer agent |
| Pratishtha | Backend — Diagnosis & Experimentation | Failure taxonomy, Diagnostician agent, Experimenter agent |
| Ashita | Backend — Governance & Persistence | Governor agent, Agent Registry |
| Divya | Full-Stack — Interface & Narrator | Narrator agent, FastAPI layer, React dashboard |

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Meta-Level Loop                     │
│                                                      │
│  ┌──────────┐   ┌──────────────┐   ┌─────────────┐  │
│  │ Observer │──▶│ Diagnostician│──▶│ Experimenter│  │
│  └──────────┘   └──────────────┘   └─────────────┘  │
│       ▲                                    │         │
│       │                                    ▼         │
│  ┌────┴──────┐                      ┌──────────────┐ │
│  │ TaskRunner│                      │   Governor   │ │
│  └────┬──────┘                      └──────┬───────┘ │
│       │              ┌──────────┐          │         │
│       │◀─ loop ──────│ Registry │◀─ commit─┘         │
│       │              └──────────┘                    │
│       │                                              │
│       └──────────────── exit ──────▶ Narrator        │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│              Object-Level Layer                      │
│  Pluggable test agents that run against task suites  │
│  Agent A1: ReAct multi-hop Q&A                       │
│  Agent A2: Tool-use structured lookup                │
└─────────────────────────────────────────────────────┘
```

**Orchestration:** LangGraph state machine
**Backend:** Python, FastAPI, SQLite
**Frontend:** React, TypeScript, Vite, Tailwind, Recharts
**LLM:** Claude (Anthropic API)

---

## Repo Structure

```
ai-k-14/
├── backend/
│   ├── agents/
│   │   ├── object_level/       # pluggable test agents
│   │   └── meta/               # Observer, Diagnostician, Experimenter, Governor, Narrator
│   ├── graph/                  # LangGraph state machine
│   ├── registry/               # Agent config version store
│   ├── tasks/                  # Task suites + TaskRunner
│   └── api/                    # FastAPI endpoints
├── frontend/
│   └── src/
│       ├── views/              # AgentPerformance, PromptDiff
│       └── components/
├── contracts/                  # Shared schemas (trace, config, task, API spec)
└── docs/
    ├── plan.md                 # Original problem statement & architecture
    ├── implementation.md       # Full team implementation plan
    ├── project.md              # Project reference doc
    ├── workflow.md             # Team workflow & Git conventions
    ├── shipra.md               # Shipra's week-by-week plan
    ├── pratishtha.md           # Pratishtha's week-by-week plan
    ├── ashita.md               # Ashita's week-by-week plan
    └── divya.md                # Divya's week-by-week plan
```

---

## Quick Links

| Document | Purpose |
|----------|---------|
| [docs/project.md](docs/project.md) | Full architecture, tech stack, scope |
| [docs/workflow.md](docs/workflow.md) | Git conventions, weekly rhythm, tracking |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, dev environment, running the project |
| [docs/shipra.md](docs/shipra.md) | Shipra's tasks |
| [docs/pratishtha.md](docs/pratishtha.md) | Pratishtha's tasks |
| [docs/ashita.md](docs/ashita.md) | Ashita's tasks |
| [docs/divya.md](docs/divya.md) | Divya's tasks |

---

## Timeline

8 weeks to demo-ready MVP. See [docs/implementation.md](docs/implementation.md) for the full plan.

| Milestone | Week |
|-----------|------|
| Shared contracts locked | 1 |
| Object-level agents running | 2 |
| LangGraph skeleton wired | 3 |
| Observer + Diagnostician on real traces | 4 |
| First end-to-end loop run | 5 |
| Dashboard live with real data | 6 |
| Full loop clean, Registry populated | 7 |
| Demo-ready | 8 |
