# Per-Person Implementation Plan
## Option 5: Self-Improving Meta-Agent Evaluator
**Team size:** 3 backend engineers + 1 full-stack engineer
**Target timeline:** 8 weeks to demo-ready MVP

---

## Team Structure

| Role | Name | Core Ownership |
|------|------|---------------|
| Backend — Infrastructure & Observer | Shipra | Object-Level Layer + LangGraph orchestration + Observer |
| Backend — Diagnosis & Experimentation | Pratishtha | Diagnostician + Failure taxonomy + Experimenter + A/B testing |
| Backend — Governance & Persistence | Ashita | Governor + Agent Registry (version store) |
| Full-Stack — Interface & Narrator | Divya | Narrator + FastAPI API layer + React dashboard |

---

## Shared Infrastructure (Week 1 — All)

Before individual work begins, the team aligns on shared contracts. All five people contribute to this in Week 1.

**Decisions to lock in Week 1:**
- Python version, dependency manager (uv or poetry), repo structure
- LangGraph version and state schema design
- Execution trace format (the canonical JSON schema that all agents emit and consume)
- Agent config schema (the versioned prompt + parameter format the Registry stores)
- Task suite format (input/expected output/evaluation rubric per task)
- API contract between FastAPI backend and React frontend
- Git branching convention and PR review pairing

**Deliverable:** A `contracts/` folder at the repo root with:
- `trace_schema.json` — execution trace format
- `agent_config_schema.json` — versioned agent config format
- `task_schema.json` — task suite item format
- `api_spec.yaml` — OpenAPI spec for the FastAPI layer

---

## Shipra — Object-Level Layer + LangGraph Orchestration + Observer

**Summary:** Builds the foundation the rest of the system runs on. Owns the pluggable agent registry that the test agents slot into, the LangGraph state machine that sequences the meta-loop, and the Observer agent that turns raw execution traces into structured failure data.

### Week 1
- Define and document the execution trace schema (coordinate with full team)
- Set up the Python project scaffold: `backend/`, `agents/`, `graph/`, `tasks/`, `registry/`
- Write the `TaskRunner` class: takes a task suite and an agent config, runs the agent, captures stdout/stderr/tool calls/token usage/pass-fail into a structured trace

### Week 2
- Build two object-level test agents to populate the evaluation registry:
  - Agent A1: a simple ReAct agent solving multi-hop Q&A tasks (HotpotQA-style)
  - Agent A2: a tool-use agent solving structured data lookup tasks
- Write the task suite for both: 20 tasks each, with ground-truth answers and evaluation rubrics
- Validate that `TaskRunner` produces correct traces for both agents

### Week 3
- Build the LangGraph state machine skeleton:
  - Define the `MetaLoopState` TypedDict
  - Wire the node sequence: `run_agents → observe → diagnose → experiment → govern → narrate → loop`
  - Implement conditional edge: loop back to `run_agents` if Governor rejects, else exit to `narrate`
  - Stub all nodes except `run_agents` (others will be filled in by their owners)
- Integration point: hand the stub graph to Person B, C, D, E with the state schema so they can implement their nodes

### Week 4
- Build the Observer agent:
  - Input: raw execution trace batch from `TaskRunner`
  - Process: classify each trace into the failure taxonomy (see Person B's taxonomy — use theirs, don't invent a parallel one)
  - Output: failure distribution per agent — `{agent_id, task_id, failure_type, severity, trace_excerpt}`
- Write unit tests for Observer classification on synthetic traces

### Week 5
- Wire Observer into the LangGraph graph (replace the stub node)
- Integration testing: run A1 and A2 through `TaskRunner`, pipe output into Observer, validate failure distributions look correct
- Performance: ensure the Observer node completes in under 60 seconds for a 20-task batch

### Week 6
- Buffer week for integration issues — A's graph is the critical path
- If ahead: begin building a third object-level agent (Option 1's Scout as a preview), so the demo has a more interesting test subject

### Week 7–8
- Support integration with Person E's FastAPI endpoints — the graph needs to expose a `run_loop()` entrypoint the API can call
- Write integration tests for the full loop (A → B → C → D → E nodes firing in sequence)
- Demo prep: ensure the loop runs cleanly end-to-end on both test agents

**Key dependencies:**
- Blocks everyone: execution trace schema (Week 1), LangGraph state schema (Week 3)
- Blocked by: Person B's failure taxonomy (needed before Observer can classify, Week 4)

---

## Pratishtha — Diagnostician + Failure Taxonomy + Experimenter

**Summary:** Owns the conceptual core of the system — the failure taxonomy that makes the meta-loop meaningful — and the Diagnostician agent that reasons causally over failure distributions to produce hypotheses.

### Week 1
- Research and define the failure taxonomy collaboratively with the team:
  - `hallucination` — agent asserts false facts
  - `tool_misuse` — wrong tool called, wrong arguments, tool called unnecessarily
  - `reasoning_collapse` — chain-of-thought breaks down, contradictory intermediate steps
  - `context_overflow` — agent loses track of earlier context, repeats work, forgets constraints
  - `goal_drift` — agent pursues a sub-goal at the expense of the original task
- Document severity levels for each: `critical`, `major`, `minor`
- Publish taxonomy to `contracts/failure_taxonomy.md` — this is a team-wide contract

### Week 2
- Build a labelled dataset of synthetic traces for each failure type (5 examples each)
- This dataset has two uses: (1) testing the Observer's classifier, (2) few-shot examples for the Diagnostician

### Week 3
- Build the Diagnostician agent:
  - Input: failure distribution from Observer (`{agent_id, failure_type: count, severity_breakdown}`)
  - Process: chain-of-thought reasoning over the distribution — identify dominant failure mode, generate a causal hypothesis for why it's occurring, cite trace evidence
  - Output: structured hypothesis — `{failure_mode, hypothesis, supporting_evidence, confidence, suggested_intervention_type}`
- `suggested_intervention_type` is important: it tells the Experimenter *what kind* of prompt change to try (`add_working_memory`, `clarify_tool_use_rules`, `add_output_format_constraint`, etc.)

### Week 4
- Refine Diagnostician with few-shot prompting using the Week 2 synthetic dataset
- Edge case handling: what if two failure modes are nearly tied? Generate a hypothesis for the top two; the Experimenter will run experiments for both
- Write evaluation harness for Diagnostician: given known failure distributions, does the hypothesis match what a human would diagnose?

### Week 5
- Integration: wire Diagnostician node into the LangGraph graph (coordinate with Person A)
- End-to-end test: Observer output → Diagnostician → check hypothesis quality on real agent traces from Person A's test runners

### Week 6
- Iterate on hypothesis quality based on integration results
- Add a `diagnostic_history` field to `MetaLoopState` — the Diagnostician should see prior hypotheses when generating new ones, so it doesn't re-diagnose the same failure after a fix attempt

### Week 7–8
- Support Person E's Narrator: the Narrator reads Diagnostician output to write the human report — make sure the hypothesis struct is readable and complete
- Demo prep: curate 2–3 "interesting" diagnosis examples to highlight in the demo (e.g., the system correctly identifying a working memory failure)

**Key dependencies:**
- Blocks Observer classifier (Person A Week 4): must publish taxonomy by end of Week 1
- Blocks Experimenter (Person C): must deliver hypothesis struct schema by end of Week 3
- Blocked by: Observer output schema (Person A Week 1)

---

## (Merged into Pratishtha above — Diagnosis & Experimentation are one role)

**Summary:** Owns the mechanism by which the system actually improves agents. Takes the Diagnostician's hypothesis and generates prompt variants, runs controlled A/B experiments, and records deltas. This is the most mechanically complex piece.

### Week 1
- Study the agent config schema (defined in shared Week 1 contracts)
- Design the prompt mutation operators — the set of edits the Experimenter can make:
  - `append_section(section_name, content)` — add a new section to the system prompt
  - `replace_section(section_name, new_content)` — replace an existing section
  - `add_few_shot(example)` — add an example to the prompt
  - `add_constraint(constraint_text)` — append a constraint to the instructions
  - For v1, limit to these four. No architectural changes (no adding/removing tools) until v2.
- Document these operators in `contracts/mutation_operators.md`

### Week 2
- Build the prompt generation component:
  - Input: Diagnostician hypothesis (`{failure_mode, hypothesis, suggested_intervention_type}`)
  - Process: given the intervention type, select the appropriate mutation operator and generate 2–3 variant prompts using Claude as the generator
  - Output: list of `AgentConfigVariant` objects, each a full agent config with the proposed change applied and a rationale string explaining the change
- The rationale string is important — it feeds into Person D's Governor and Person E's Narrator

### Week 3
- Build the A/B experiment runner:
  - Takes: original agent config + list of variant configs + held-out task subset (20% of the task suite, withheld from the Diagnostician's training distribution)
  - Runs: `TaskRunner` (Person A's) on original and each variant
  - Records: per-task pass rate, token usage delta, latency delta for each config
  - Output: `ExperimentResult` — `{variant_id, delta_pass_rate, delta_tokens, delta_latency, per_failure_mode_delta}`
- `per_failure_mode_delta` is key: did the targeted failure mode improve, and did other failure modes get worse?

### Week 4
- Integration with Person A's `TaskRunner` — make sure the experiment runner calls it correctly
- Statistical note: with 20 held-out tasks, the signal is noisy. Add a confidence interval to `ExperimentResult`. The Governor will use this when deciding whether to accept.
- Handle the failure case: if all variants perform worse than the original, output a `null_result` flag so the Governor can decide to skip this iteration

### Week 5
- Wire Experimenter node into the LangGraph graph
- Integration test: Diagnostician output → Experimenter → validate that generated variants are sensible and experiments run cleanly

### Week 6
- Iterate based on variant quality: are the generated prompts actually different and targeted? Tune the generation prompt.
- Add experiment caching: if the same hypothesis is generated twice (the diagnostic history didn't change), skip re-running the experiment and return the cached result

### Week 7–8
- Support Person D's Governor: make sure `ExperimentResult` has everything the Governor needs to make an accept/reject decision
- Demo prep: curate one end-to-end experiment story — original prompt, what the Diagnostician said, what variant was generated, what the experiment showed

**Key dependencies:**
- Blocked by: Person B's hypothesis struct schema (Week 3), Person A's `TaskRunner` (Week 2)
- Blocks: Governor (Person D Week 3)

---

## Ashita — Governor + Agent Registry

**Summary:** Owns the decision-making layer and the persistence layer. The Governor decides which improvements to accept; the Registry stores the version-controlled history of agent configs. Together these make the self-improvement loop safe and auditable.

### Week 1
- Design the Agent Registry data model:
  - `AgentConfig` — `{agent_id, version, timestamp, system_prompt, tools, metadata}`
  - `VersionHistory` — ordered list of `AgentConfig` with diffs between versions
  - Storage: SQLite for v1 (simple, no infra dependencies); PostgreSQL as a v2 upgrade path
- Write the Registry class: `get_current(agent_id)`, `commit(agent_config, rationale)`, `rollback(agent_id, version)`, `diff(agent_id, v1, v2)`

### Week 2
- Build the diff utility: given two `AgentConfig` objects, produce a structured diff showing which sections of the prompt changed and how
- This diff is consumed by Person E's dashboard diff viewer — coordinate on the output format (line-level diff is sufficient for v1)
- Write tests for the Registry: commit, retrieve, rollback, diff

### Week 3
- Build the Governor agent:
  - Input: `ExperimentResult` from Experimenter + current `VersionHistory` from Registry
  - Decision logic:
    1. Did the targeted failure mode improve by ≥10%? (threshold is configurable)
    2. Did any other failure mode worsen by ≥5%? (regression guard)
    3. Is the improvement statistically significant given the confidence interval?
    4. Has this type of change been tried before and failed? (read from `VersionHistory`)
  - Output: `GovernorDecision` — `{decision: accept|reject, reason, accepted_variant_id?}`
  - If `accept`: call `Registry.commit()` with the accepted variant and its rationale
  - If `reject`: log the rejection reason into `MetaLoopState` and loop back

### Week 4
- Regression guard implementation: the Governor must check that accepting a new prompt doesn't degrade capabilities that were previously working. This requires maintaining a baseline performance snapshot per agent config version.
- Add `baseline_snapshot` to the Registry: when a config is committed, store its full performance profile across all failure modes

### Week 5
- Wire Governor node into the LangGraph graph
- Integration test: Experimenter output → Governor decision → Registry commit → loop back

### Week 6
- Termination condition: the loop should exit when (a) the Governor accepts a config with improvement across the targeted failure mode and no regressions, or (b) N iterations have passed without improvement (configurable, default 5). Implement this as a conditional edge in the LangGraph graph — coordinate with Person A.
- Human-in-the-loop hook: add an optional `require_human_approval` flag on the Governor. When set, pause the loop and emit a webhook/callback. Person E's dashboard will show a pending approval UI state.

### Week 7–8
- Expose Registry read endpoints to Person E's API layer: version history, diff between any two versions, current config
- Demo prep: ensure the Registry has a clean history from the integration test runs — this is what the dashboard's version history view will show

**Key dependencies:**
- Blocked by: Experimenter `ExperimentResult` schema (Person C Week 3)
- Blocks: Person E's version history dashboard view (needs Registry read API)

---

## Divya — Narrator + FastAPI API Layer + React Dashboard

**Summary:** Owns the human interface for the entire system. The Narrator agent generates readable improvement reports; the FastAPI layer exposes the loop to the outside world; the React dashboard is what you show in the demo.

### Week 1
- Set up the FastAPI project scaffold in `backend/api/`
- Set up the React project scaffold in `frontend/` (Vite + TypeScript + Tailwind)
- Define the API contract with the team (`api_spec.yaml` in `contracts/`) — this is the handshake between backend and frontend
- Key endpoints to spec out:
  - `POST /loop/start` — kick off the meta-improvement loop for a given agent
  - `GET /loop/{run_id}/status` — poll for current loop state
  - `GET /agents/{agent_id}/history` — get version history from Registry
  - `GET /agents/{agent_id}/diff?v1=N&v2=M` — get prompt diff between two versions
  - `GET /agents/{agent_id}/performance` — get performance curves across versions
  - `GET /loop/{run_id}/report` — get the Narrator's final report

### Week 2
- Build the Narrator agent:
  - Input: full `MetaLoopState` at loop exit — includes failure distributions, diagnostician hypotheses, experiment results, governor decisions, and registry diffs
  - Output: a structured human-readable report with sections:
    - **What failed:** which failure modes, at what rate, with example traces
    - **What the system diagnosed:** the causal hypotheses, in plain English
    - **What was tried:** the prompt variants generated and what each was targeting
    - **What worked:** the accepted change, the delta in performance, before/after prompt diff
    - **Current agent state:** what the agent looks like now vs. when the loop started
  - Write for two audience levels: `engineer` (includes trace excerpts and prompt diffs) and `executive` (summary only)

### Week 3
- Build the React dashboard shell:
  - Layout: top nav with two views — "Agent Performance" and "Prompt Diff"
  - Agent selector dropdown
  - Version history timeline component (horizontal, showing accepted configs as nodes)

### Week 4
- **Agent Performance view:**
  - Performance curves: line chart (Recharts) — pass rate per version, per failure mode
  - Radar chart: failure mode breakdown for the current version vs. prior version
  - Version history panel: list of commits with rationale strings from the Experimenter/Governor

### Week 5
- **Prompt Diff view:**
  - Diff viewer component: side-by-side view of two prompt versions with line-level highlighting (use `react-diff-viewer` or build a lightweight version)
  - Wire to `GET /agents/{agent_id}/diff` endpoint
  - Narrator report panel: rendered markdown of the Narrator's improvement report

### Week 6
- Wire up FastAPI endpoints to the actual LangGraph graph and Registry (now that Person A's graph and Person D's Registry are integration-tested)
- Add Server-Sent Events (SSE) endpoint: `GET /loop/{run_id}/stream` — emits loop state updates as the graph executes so the dashboard can show live agent traces
- Live trace panel in the dashboard: shows which LangGraph node is currently active and why

### Week 7
- Human-in-the-loop UI: if Person D's Governor is in `require_human_approval` mode, the dashboard shows a "Pending Approval" state with the proposed change and experiment results, and an Approve/Reject button
- Polish: loading states, error handling, empty states

### Week 8
- Demo run: full end-to-end walkthrough from the dashboard — start a loop, watch it run, see the improvement report, inspect the prompt diff
- Record a demo video as backup

**Key dependencies:**
- Blocked by: Registry read API (Person D Week 7), LangGraph `run_loop()` entrypoint (Person A Week 6)
- Blocks nothing — but the dashboard is the demo artifact, so it must be polished by Week 8

---

## Integration Milestones

| Week | Milestone | Who |
|------|-----------|-----|
| 1 | Contracts locked (`trace_schema`, `agent_config_schema`, `task_schema`, `api_spec`) | All |
| 2 | Two object-level test agents running and producing traces | Shipra |
| 3 | LangGraph graph skeleton with all stub nodes wired | Shipra |
| 3 | Failure taxonomy published | Pratishtha |
| 4 | Observer classifying real traces | Shipra + Pratishtha |
| 4 | Diagnostician producing hypotheses on real traces | Pratishtha |
| 5 | Experimenter running A/B experiments on real traces | Pratishtha |
| 5 | Governor making accept/reject decisions | Ashita |
| 5 | First end-to-end loop run (even if ugly) | Shipra + Pratishtha + Ashita |
| 6 | FastAPI endpoints live and returning real data | Divya |
| 6 | Dashboard showing real performance data | Divya |
| 7 | Full loop running cleanly, Registry has clean version history | All |
| 8 | Demo-ready: loop + dashboard + Narrator report | All |

---

## v1 Scope Constraints (Do Not Cross)

These are the scope guards that keep the 8-week timeline realistic:

- **Prompt-only changes in v1.** The Experimenter modifies system prompts only — no tool changes, no architectural changes, no adding/removing LangGraph nodes. Architectural self-modification is v2.
- **2 object-level test agents.** Agent A1 (multi-hop Q&A) and Agent A2 (tool-use). Option 1's Scout can be Agent A3 as a stretch goal in Week 6.
- **SQLite for the Registry.** No infra dependencies in v1.
- **20 tasks per agent.** Small enough to run fast, large enough to get a meaningful signal.
- **The loop terminates.** It does not run indefinitely. Maximum 5 iterations before a human must review. This is a safety constraint, not a feature gap.

---

## v2 Stretch Goals (Post-MVP)

- Architectural self-modification: Experimenter can propose adding/removing tools or changing graph topology
- Option 1's Multi-Agent Research Synthesizer as a full object-level agent in the registry
- Automated task suite generation: the meta-system generates new tasks based on observed failure modes
- Multi-agent debate between Diagnostician hypotheses (parallel investigation tracks)
- Public leaderboard: submit an agent, get an improvement report
