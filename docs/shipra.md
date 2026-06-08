# Shipra — Backend Engineer: Infrastructure & Observer

## Your Role

You are building the foundation the rest of the system runs on.

Without your work, nothing else can start. The TaskRunner is how agents get evaluated. The LangGraph graph is the skeleton every other agent slots into. The Observer is the first meta-agent in the loop.

**You own:**
- Object-Level Layer (TaskRunner + test agents A1 and A2)
- LangGraph state machine (the meta-loop skeleton)
- Observer agent

---

## How Your Piece Fits

```
YOU BUILD THIS
     │
     ▼
[TaskRunner] ──runs──▶ [Agent A1 / A2]
                                │
                          execution traces
                                │
                                ▼
                          [Observer]  ◀── YOU BUILD THIS
                                │
                          failure distribution
                                │
                                ▼
                        [Diagnostician]  ◀── Pratishtha picks up here
```

The LangGraph graph you build in Week 3 is the skeleton that Pratishtha, Ashita, and Divya plug their nodes into. You set the `MetaLoopState` schema — everyone depends on it.

---

## What You Receive From Others

| What | From | When |
|------|------|------|
| Failure taxonomy (5 types + severities) | Pratishtha | End of Week 1 |
| API spec review/feedback | Divya | Week 1 |

That's it. You are mostly a **source**, not a consumer. Your outputs unblock everyone else.

---

## What You Hand Off to Others

| What | To | When | Why they need it |
|------|----|----|-----------------|
| Execution trace schema | Everyone | End of Week 1 | Every agent produces or consumes traces |
| LangGraph state schema (`MetaLoopState`) | Pratishtha, Ashita, Divya | End of Week 3 | They need to implement their nodes against it |
| `TaskRunner` class | Pratishtha | Week 2 | Experimenter calls TaskRunner to run A/B tests |
| Observer output format | Pratishtha | Week 4 | Diagnostician reads Observer output |
| `run_loop()` entrypoint | Divya | Week 6 | API calls this to start the meta-loop |

---

## Week-by-Week Plan

### Week 1 — Contracts & Scaffold

**Goal:** Lock the shared schemas. Set up the project skeleton everyone will build into.

Tasks:
- Define the execution trace schema — what `TaskRunner` outputs after running an agent. Coordinate with Pratishtha (she needs failure type fields), Ashita (she needs config version fields), and Divya (she needs this for the API). Publish to `contracts/trace_schema.json`.
- Define the agent config schema — the format the Registry stores. Coordinate with Ashita. Publish to `contracts/agent_config_schema.json`.
- Set up the Python project scaffold: `backend/agents/`, `backend/graph/`, `backend/tasks/`, `backend/registry/`, `backend/api/`
- Create a `backend/requirements.txt` with: `langgraph`, `anthropic`, `fastapi`, `uvicorn`, `sqlalchemy`, `pytest`, `black`

Deliverable by Friday: schemas published in `contracts/`, folder structure committed.

---

### Week 2 — TaskRunner + Test Agents

**Goal:** Agents A1 and A2 running. Clean traces coming out.

Tasks:
- Build the `TaskRunner` class (`backend/tasks/runner.py`):
  - Takes: an agent config + a task suite (list of task items from `contracts/task_schema.json`)
  - Runs: the agent against each task
  - Captures: tool calls, token usage, intermediate reasoning steps, final answer, pass/fail (compared to ground-truth)
  - Outputs: list of trace objects matching `contracts/trace_schema.json`
- Build Agent A1 (`backend/agents/object_level/agent_a1.py`):
  - A ReAct agent solving multi-hop Q&A tasks
  - Use Claude as the LLM via the Anthropic SDK
  - Write 20 tasks in `backend/tasks/suites/agent_a1_tasks.json` — multi-hop questions with ground-truth answers
- Build Agent A2 (`backend/agents/object_level/agent_a2.py`):
  - A tool-use agent solving structured data lookup tasks (give it a search tool and a data store)
  - Write 20 tasks in `backend/tasks/suites/agent_a2_tasks.json`
- Validate: run `TaskRunner` on both agents, check that output traces match the schema

Deliverable by Friday: both agents runnable via `TaskRunner`, traces validated against schema.

---

### Week 3 — LangGraph Skeleton

**Goal:** The full meta-loop graph wired with stub nodes. Everyone else can start implementing their nodes.

Tasks:
- Define `MetaLoopState` as a `TypedDict` in `backend/graph/state.py`:
  ```python
  class MetaLoopState(TypedDict):
      agent_id: str
      task_suite: list[dict]
      execution_traces: list[dict]
      failure_distribution: dict         # filled by Observer
      diagnostician_hypothesis: dict     # filled by Diagnostician
      experiment_results: list[dict]     # filled by Experimenter
      governor_decision: dict            # filled by Governor
      narrator_report: str               # filled by Narrator
      iteration_count: int
      diagnostic_history: list[dict]     # prior hypotheses, for context
  ```
- Build the LangGraph graph in `backend/graph/meta_loop.py`:
  - Node: `run_agents` — calls `TaskRunner`, writes traces to state
  - Node: `observe` — stub (returns empty failure_distribution)
  - Node: `diagnose` — stub (returns empty hypothesis)
  - Node: `experiment` — stub (returns empty experiment_results)
  - Node: `govern` — stub (returns reject decision)
  - Node: `narrate` — stub (returns empty string)
  - Conditional edge from `govern`: if accept → `narrate`, if reject and iteration < 5 → `run_agents`, if reject and iteration >= 5 → `narrate`
  - Expose a `run_loop(agent_id: str) -> MetaLoopState` function
- Publish `MetaLoopState` schema to the team — this is what Pratishtha, Ashita, and Divya implement against

Deliverable by Friday: graph runs end-to-end with stubs (loop runs, terminates, returns state).

---

### Week 4 — Observer Agent

**Goal:** Observer classifying real traces into failure types.

Tasks:
- Build the Observer agent (`backend/agents/meta/observer.py`):
  - Input: list of execution traces from `MetaLoopState.execution_traces`
  - For each trace: call Claude with the trace and ask it to classify the failure type against the taxonomy Pratishtha published
  - Output: failure distribution — for each `agent_id`, a dict of `{failure_type: count, severity_breakdown: {...}, flagged_traces: [...]}`
  - Write this to `MetaLoopState.failure_distribution`
- Replace the `observe` stub node in the LangGraph graph with the real Observer
- Write unit tests: create synthetic traces for each failure type, confirm Observer classifies them correctly (`backend/tests/test_observer.py`)

Note: use Pratishtha's failure taxonomy (`contracts/failure_taxonomy.md`) for the classification prompt — don't invent your own categories.

Deliverable by Friday: Observer running on real A1/A2 traces, producing correct failure distributions.

---

### Week 5 — Integration

**Goal:** Observer output feeding into Pratishtha's Diagnostician. End-to-end loop producing something real.

Tasks:
- Wire the real Observer node into the graph (done in Week 4, but now test it with real data)
- Integration test: run `run_loop()` — TaskRunner → Observer → Diagnostician stub — confirm the state flows correctly
- Performance check: Observer should complete in under 60 seconds for a 20-task batch. If not, batch the Claude calls.
- Fix anything that breaks when Observer output hits Pratishtha's Diagnostician node

Deliverable by Friday: end-to-end loop running with real Observer output feeding into (at minimum stub) Diagnostician.

---

### Week 6 — Expose the Loop + Integration Support

**Goal:** Divya can call `run_loop()` from the FastAPI endpoint. Graph is the critical path for the whole demo.

Tasks:
- Ensure `run_loop()` is clean and callable: takes `agent_id`, returns `MetaLoopState` when done
- Work with Divya on the Server-Sent Events (SSE) streaming endpoint — the graph needs to emit progress events at each node transition so the dashboard can show live status
- Support Pratishtha and Ashita with any integration issues from their nodes plugging into the graph
- If ahead: begin building Agent A3 (Option 1's Scout as a preview object-level agent)

---

### Weeks 7–8 — Demo Prep & Integration Testing

Tasks:
- Write end-to-end integration tests: full loop running cleanly on both test agents
- Support Divya with any API / state serialisation issues
- Make the loop reliable — it should run without crashing for the demo
- Demo prep: 2–3 clean loop runs with readable output, ready to show

---

## Technical Notes

**LangGraph:** Use `langgraph` (not the older `langchain` graph). Nodes are functions that take `MetaLoopState` and return a partial state update. Use `StateGraph` with `TypedDict` state.

**Claude API:** Use the Anthropic Python SDK. Use streaming for longer inference calls to avoid timeouts.

**TaskRunner design:** Keep it synchronous in v1. Async is a v2 optimization.

**Observer classification:** Frame the classification as a structured output task. Use Claude with a JSON response format. Give it the failure taxonomy as context in the system prompt, not in every user message.

---

## Getting Started

```bash
# After following CONTRIBUTING.md setup:

cd backend
python -m venv .venv
.venv\Scripts\activate  # Windows
pip install -r requirements.txt

# Run tests
pytest tests/

# Try the TaskRunner manually (once built)
python -c "from tasks.runner import TaskRunner; print('ok')"
```

First thing to build: `contracts/trace_schema.json`. Nothing else can start without it.
