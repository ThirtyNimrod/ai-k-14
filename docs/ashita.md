# Ashita — Backend Engineer: Governance & Persistence

## Your Role

You own the decision-making layer and the memory of the system.

The **Governor** is where the self-improvement loop either advances or loops back. Without a Governor, the system would blindly accept every prompt change — including ones that improve one failure mode while breaking two others. The Governor is what makes the loop safe.

The **Agent Registry** is the system's memory. It records every accepted agent config, every rejected change, and the performance snapshot at each version. Without the Registry, there's no version history, no diff view, and no way to roll back a bad change.

Your work is also what powers two of the most important parts of Divya's dashboard: the version history timeline and the prompt diff viewer.

**You own:**
- Governor agent
- Agent Registry (version store + diff utility)

---

## How Your Piece Fits

```
[Experimenter] ──ExperimentResult──▶ [Governor]  ◀── YOU BUILD THIS
                                           │
                                    accept / reject
                                           │
                          ┌── reject ──────┤
                          ▼                │
                     (loop back)           │ accept
                                           ▼
                                     [Registry]  ◀── YOU BUILD THIS
                                     commit new config
                                           │
                                     [Narrator] ◀── Divya reads Registry for reports
                                     [Dashboard] ◀── Divya reads Registry for version history
```

---

## What You Receive From Others

| What | From | When |
|------|------|------|
| Execution trace schema | Shipra | End of Week 1 |
| Task schema | Shipra | End of Week 1 |
| `MetaLoopState` schema | Shipra | End of Week 3 |
| Diagnostician hypothesis struct | Pratishtha | End of Week 3 |
| `ExperimentResult` struct | Pratishtha | End of Week 4 |

---

## What You Hand Off to Others

| What | To | When | Why they need it |
|------|----|----|-----------------|
| Registry data model design | Shipra | Week 1 | Informs the agent config schema |
| Registry read API | Divya | Week 6 | Dashboard version history + diff viewer |
| `GovernorDecision` struct | Divya (Narrator), Shipra (graph wiring) | Week 3 | Narrator summarises decisions; graph routes on accept/reject |
| Baseline performance snapshots | Pratishtha | Week 4 | Experimenter needs to know what "no regression" means |

---

## Week-by-Week Plan

### Week 1 — Registry Data Model + Contracts

**Goal:** Design the data structures everything else will be stored in. Get input from the team on what they need the Registry to hold.

Tasks:
- Design the Registry data model and discuss with Shipra (she's writing the agent config schema):
  ```
  AgentConfig:
    agent_id       string
    version        int (auto-incrementing per agent)
    timestamp      datetime
    system_prompt  string
    tools          json (list of tool definitions)
    metadata       json (arbitrary key-value, e.g. {"created_by": "governor", "rationale": "..."})

  VersionHistory:
    agent_id       string
    versions       list[AgentConfig]  (ordered oldest-first)

  PerformanceSnapshot:
    agent_id       string
    version        int
    pass_rate      float
    failure_mode_breakdown  json  (per failure mode: {count, severity_dist})
    task_suite_id  string
  ```
- Contribute to `contracts/agent_config_schema.json` (coordinate with Shipra)
- Contribute to `contracts/task_schema.json` (include a `task_suite_id` field so snapshots can reference which suite they were evaluated against)

Deliverable by Friday: data model designed and shared with the team, input given on `agent_config_schema.json`.

---

### Week 2 — Agent Registry Implementation

**Goal:** A working Registry with full CRUD and diff capability.

Tasks:
- Build `backend/registry/agent_registry.py`:
  - Storage: SQLite using SQLAlchemy (no infrastructure dependencies)
  - Implement:
    - `get_current(agent_id: str) -> AgentConfig` — returns the latest version
    - `get_version(agent_id: str, version: int) -> AgentConfig` — returns a specific version
    - `get_history(agent_id: str) -> list[AgentConfig]` — returns full version list
    - `commit(agent_config: AgentConfig, rationale: str) -> int` — saves a new version, returns new version number
    - `rollback(agent_id: str, version: int) -> AgentConfig` — restores an old version as the new current
    - `diff(agent_id: str, v1: int, v2: int) -> dict` — returns a line-level diff of the `system_prompt` field between two versions
- Build `backend/registry/performance_store.py`:
  - `save_snapshot(agent_id, version, pass_rate, failure_breakdown, task_suite_id)`
  - `get_snapshot(agent_id, version) -> PerformanceSnapshot`
  - `get_all_snapshots(agent_id) -> list[PerformanceSnapshot]` (used by the dashboard's performance curves)
- Write tests for all of the above (`backend/tests/test_registry.py`)

**Diff format** — coordinate with Divya on this because she's building the diff viewer:
```json
{
  "agent_id": "agent_a1",
  "v1": 1,
  "v2": 2,
  "diff": [
    {"line": 3, "type": "removed", "content": "You are a helpful assistant."},
    {"line": 3, "type": "added", "content": "You are a helpful assistant. Track intermediate findings in a numbered list before giving your final answer."}
  ]
}
```

Deliverable by Friday: Registry and PerformanceStore implemented and tested.

---

### Week 3 — Governor Agent

**Goal:** Build the decision-maker that accepts or rejects improvements.

Tasks:
- Build the Governor agent (`backend/agents/meta/governor.py`):
  - Input: `MetaLoopState.experiment_results` + `MetaLoopState.diagnostician_hypothesis` + Registry history
  - Decision logic (check in this order):
    1. **Improvement threshold:** Did the targeted failure mode improve by ≥10%? (configurable via env var `GOVERNOR_IMPROVEMENT_THRESHOLD`, default 0.10)
    2. **Regression guard:** Did any other failure mode worsen by ≥5%? (configurable: `GOVERNOR_REGRESSION_THRESHOLD`, default 0.05)
    3. **Statistical significance:** Is the improvement within the confidence interval above zero?
    4. **History check:** Has this `suggested_intervention_type` been tried before and rejected? (Check `MetaLoopState.diagnostic_history`)
  - If accept: call `Registry.commit()` with the accepted variant config, save a `PerformanceSnapshot`
  - If reject: log the rejection reason into `MetaLoopState`
  - Output (write to `MetaLoopState.governor_decision`):
    ```json
    {
      "decision": "accept",
      "reason": "reasoning_collapse improved by 22%, no other failure mode degraded",
      "accepted_variant_id": "v2_append_working_memory",
      "iteration": 2
    }
    ```
- Handle the case where `experiment_results` contains only `null_result: true` entries — reject immediately with reason `"no variants improved over baseline"`
- Expose thresholds as config so the team can tune them during integration testing without code changes

Publish the `GovernorDecision` struct to Shipra (she wires the conditional edge) and Divya (Narrator reads it).

Deliverable by Friday: Governor making decisions on synthetic `ExperimentResult` data, Registry committing accepted configs.

---

### Week 4 — Baseline Snapshots + Regression Guard

**Goal:** Make the regression guard work correctly. The Governor needs to know what "no regression" means, which requires a performance baseline per version.

Tasks:
- Wire baseline snapshot saving into the Governor's accept path:
  - When committing a new config to the Registry, save a full `PerformanceSnapshot` for that version
  - On the *first* run (version 1), save a baseline snapshot before any improvements are made — this is the "before" state
- Update the regression guard to compare against the baseline snapshot, not just the experiment's `per_failure_mode_delta` (which is relative to the last run, not the original)
- Test the regression scenario: artificially create an `ExperimentResult` where the targeted failure mode improves but hallucination worsens — confirm the Governor rejects it
- Integration with Pratishtha: share the `PerformanceSnapshot` format so the Experimenter can include baseline comparisons in `ExperimentResult`

Deliverable by Friday: baseline snapshots working, regression guard tested.

---

### Week 5 — LangGraph Integration

**Goal:** Governor and Registry wired into the live graph.

Tasks:
- Share your Governor node implementation with Shipra — she replaces the stub
- Integration test: Experimenter output → Governor decision → Registry commit → loop back or exit
- Confirm: when the Governor accepts, the Registry has a new version entry with the correct prompt and rationale
- Confirm: when the Governor rejects, the loop correctly routes back to `run_agents`
- Confirm: when 5 iterations pass without acceptance, the loop exits to `narrate`

Deliverable by Friday: Governor live in the graph, Registry holding real version history from integration test runs.

---

### Week 6 — Registry Read API for Dashboard

**Goal:** Divya can call the Registry from FastAPI endpoints. This is what populates the dashboard.

Tasks:
- Work with Divya on the API endpoints she needs. Based on the API spec, implement or validate:
  - Registry-backed endpoints that Divya's FastAPI layer will call:
    - `get_history(agent_id)` — version timeline
    - `get_snapshot(agent_id, version)` — performance data for a version
    - `get_all_snapshots(agent_id)` — all performance data (for the performance curve chart)
    - `diff(agent_id, v1, v2)` — prompt diff (for the diff viewer)
  - These are not FastAPI routes — those are Divya's job. These are the Registry methods she calls internally.
- Verify the diff output format matches what Divya's `react-diff-viewer` component expects
- Populate the Registry with data from your integration test runs so Divya has real data to build against

Deliverable by Friday: Registry read methods callable by Divya, populated with real data.

---

### Weeks 7–8 — Demo Prep

Tasks:
- Make sure the Registry has a clean, readable version history from the full integration test runs
- Ensure `rollback()` is tested — in case something goes wrong during the demo, you want to be able to revert
- Support Divya's dashboard with any data format questions
- Demo prep: confirm the Registry shows at least 2 accepted versions with readable rationale strings and meaningful performance deltas between them

---

## Technical Notes

**SQLite + SQLAlchemy:** Use SQLAlchemy Core (not ORM) for v1 — simpler, fewer abstractions, easier to debug. The DB file lives at `backend/registry/agentmirror.db`. Add this path to `.gitignore`.

**Diff implementation:** Python's `difflib.unified_diff` is sufficient for v1. Convert the output to the line-level JSON format for Divya's frontend — don't expose raw unified diff strings to the API.

**Thresholds as config:** Use environment variables with sensible defaults. The values in the plan (10% improvement, 5% regression) are starting points. During integration testing, you may need to adjust them based on real data.

**Idempotency:** `commit()` should be safe to call twice with the same data — it should detect a duplicate and return the existing version number rather than creating a duplicate entry.

---

## Getting Started

```bash
cd backend
.venv\Scripts\activate

# Create the DB (once SQLAlchemy setup is done)
python -c "from registry.agent_registry import AgentRegistry; AgentRegistry().init_db()"

# Run your tests
pytest tests/test_registry.py
```

First thing to build: the data model (Week 1). Contribute to the `agent_config_schema.json` contract — Shipra is leading it but needs your input on what the Registry needs to store.
