# AgentMirror — Project Reference

## Problem Statement

Agent evaluation is broken. We build LangGraph pipelines, AutoGen systems, and RAG stacks — then evaluate them with vibes, cherry-picked demos, or static benchmarks that don't reflect production behaviour.

Three specific problems:

**Benchmark Blindness.** Static benchmarks (MMLU, HotpotQA, AgentBench) measure fixed capabilities. They cannot evaluate emergent agent behaviours like recovery from tool failure, multi-step planning under uncertainty, or graceful degradation when context windows are exceeded. An agent can score well on benchmarks and fail catastrophically in production.

**The Prompt Brittleness Loop.** Engineers improve agents by manually inspecting failures, rewriting prompts, and re-testing. This loop is slow, subjective, and non-systematic. There is no feedback signal that says *why* a prompt failed — only that it did.

**No Meta-Cognition.** Current agent frameworks have no mechanism to reason about their own performance, identify failure modes, and propose architectural improvements. This is the missing layer between LLMOps monitoring and actual self-improvement.

AgentMirror closes this loop.

---

## System Architecture

The system operates on two levels: the **object level** (agents being evaluated) and the **meta level** (agents doing the evaluating and improving).

### Object-Level Layer

A registry of pluggable test agents. Each agent runs against a task suite and emits a structured **execution trace**: tool calls made, tokens used, intermediate reasoning steps, final output, pass/fail signal.

v1 ships with two test agents:
- **Agent A1** — ReAct agent, multi-hop Q&A tasks (HotpotQA-style, 20 tasks)
- **Agent A2** — Tool-use agent, structured data lookup tasks (20 tasks)

### Meta-Level Agents

#### Observer
- **Input:** batch of raw execution traces from TaskRunner
- **Output:** failure distribution — `{agent_id, task_id, failure_type, severity, trace_excerpt}`
- **What it does:** classifies each trace against the failure taxonomy, builds a per-agent failure distribution

#### Diagnostician
- **Input:** failure distribution from Observer
- **Output:** causal hypothesis — `{failure_mode, hypothesis, supporting_evidence, confidence, suggested_intervention_type}`
- **What it does:** reasons over the failure distribution to generate a causal hypothesis for why the dominant failure mode is occurring. Uses chain-of-thought, not pattern matching.

#### Experimenter
- **Input:** Diagnostician hypothesis
- **Output:** `ExperimentResult` — `{variant_id, delta_pass_rate, delta_tokens, per_failure_mode_delta, confidence_interval}`
- **What it does:** generates 2–3 prompt variants targeting the diagnosed failure mode using mutation operators, then A/B tests original vs. variants on a held-out task subset

#### Governor
- **Input:** `ExperimentResult` + current `VersionHistory` from Registry
- **Output:** `GovernorDecision` — `{decision: accept|reject, reason, accepted_variant_id?}`
- **What it does:** applies acceptance criteria (improvement threshold, regression guard, statistical significance), commits accepted configs to the Registry, loops back on rejection

#### Narrator
- **Input:** complete `MetaLoopState` at loop exit
- **Output:** structured improvement report (two audience levels: `engineer`, `executive`)
- **What it does:** produces a human-readable account of what failed, what was diagnosed, what was tried, what worked, and what the agent looks like now

### LangGraph State Machine

```
run_agents → observe → diagnose → experiment → govern
                                                  │
                              ┌── reject ◀────────┤
                              ▼                   │
                          (loop back)             │
                                          accept ─┘
                                              │
                                              ▼
                                           narrate → output
```

The loop terminates when the Governor accepts a change, or after 5 iterations without acceptance (configurable). Termination without acceptance still produces a Narrator report.

---

## Failure Taxonomy

Maintained in `contracts/failure_taxonomy.md`. The canonical five failure modes:

| Type | Description |
|------|-------------|
| `hallucination` | Agent asserts false facts |
| `tool_misuse` | Wrong tool called, wrong arguments, unnecessary tool call |
| `reasoning_collapse` | Chain-of-thought breaks down; contradictory intermediate steps |
| `context_overflow` | Agent loses track of earlier context, repeats work, forgets constraints |
| `goal_drift` | Agent pursues a sub-goal at the expense of the original task |

Each failure is tagged with severity: `critical`, `major`, `minor`.

---

## Prompt Mutation Operators (v1)

The Experimenter's change surface is intentionally limited in v1 to prompt-only changes:

| Operator | Effect |
|----------|--------|
| `append_section(name, content)` | Add a new section to the system prompt |
| `replace_section(name, content)` | Replace an existing section |
| `add_few_shot(example)` | Add an example to the prompt |
| `add_constraint(text)` | Append a constraint to the instructions |

No tool changes, no architectural changes, no modifying the LangGraph graph. This scope bound is what makes the 8-week timeline realistic.

---

## Agent Registry

Stores version-controlled history of agent configs. Implemented in SQLite (v1).

Key schema:
```
AgentConfig:
  agent_id      string
  version       int
  timestamp     datetime
  system_prompt string
  tools         json
  metadata      json

VersionHistory:
  agent_id      string
  versions      AgentConfig[]  (ordered, with diffs)
```

Key operations: `get_current()`, `commit()`, `rollback()`, `diff(v1, v2)`

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Agent orchestration | LangGraph |
| LLM | Claude (Anthropic API) |
| Backend framework | FastAPI |
| Database | SQLite (v1) |
| Frontend | React + TypeScript + Vite |
| Styling | Tailwind CSS |
| Charts | Recharts |
| Prompt diff | react-diff-viewer |
| Python version | 3.11+ |
| Node version | 18+ |

---

## Shared Contracts

All five schemas live in `contracts/` and are locked in Week 1 before individual work splits:

| File | What it defines |
|------|----------------|
| `contracts/trace_schema.json` | Execution trace format (TaskRunner output) |
| `contracts/agent_config_schema.json` | Agent config format (Registry stores this) |
| `contracts/task_schema.json` | Task suite item format |
| `contracts/failure_taxonomy.md` | Failure types, severities, examples |
| `contracts/mutation_operators.md` | Allowed prompt change operators |
| `contracts/api_spec.yaml` | OpenAPI spec for FastAPI ↔ React |

---

## v1 Scope Constraints

These bounds prevent scope creep:

- Prompt-only changes. No tool or architectural modifications until v2.
- 2 object-level test agents (A1 and A2). Option 1's Scout is a v2 target.
- SQLite for the Registry. No infrastructure dependencies.
- 20 tasks per agent.
- Maximum 5 loop iterations before human review is required.

---

## v2 Stretch Goals

- Architectural self-modification (Experimenter proposes tool additions/removals)
- Option 1's Multi-Agent Research Synthesizer as a third object-level test agent
- Automated task suite generation from observed failure modes
- Multi-track Diagnostician (parallel hypotheses, separate experiment tracks)
- Human-in-the-loop approval UI in dashboard

---

## Dashboard Views

**Agent Performance view:**
- Line chart: pass rate per version, per failure mode over time
- Radar chart: failure mode breakdown, current vs. prior version
- Version history panel: commit list with rationale strings

**Prompt Diff view:**
- Side-by-side diff of any two prompt versions
- Narrator report panel: rendered markdown improvement report

**Live Trace panel (during loop execution):**
- Which LangGraph node is currently active
- Last trace excerpt from Observer

---

## Key Integration Points

| Handoff | From | To | Week |
|---------|------|----|------|
| Execution trace schema | Shipra | Everyone | 1 |
| Failure taxonomy | Pratishtha | Shipra (Observer), Divya (Narrator) | 1 |
| LangGraph stub graph + state schema | Shipra | Pratishtha, Ashita, Divya | 3 |
| Observer output → failure distribution | Shipra | Pratishtha | 4 |
| Diagnostician hypothesis struct | Pratishtha | Ashita, Divya | 4 |
| ExperimentResult struct | Pratishtha | Ashita | 5 |
| Registry read API | Ashita | Divya | 6 |
| `run_loop()` entrypoint | Shipra | Divya | 6 |
