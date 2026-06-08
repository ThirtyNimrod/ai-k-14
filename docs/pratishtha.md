# Pratishtha — Backend Engineer: Diagnosis & Experimentation

## Your Role

You own the conceptual core of AgentMirror and the mechanism by which it actually improves agents.

The **failure taxonomy** you define in Week 1 is used by everyone else — Shipra's Observer classifies against it, Divya's Narrator explains it. If the taxonomy is unclear or incomplete, the whole system's reasoning degrades.

The **Diagnostician** is what makes AgentMirror more than a test runner. It doesn't just say "the agent failed" — it says *why* and *what kind of change might fix it*.

The **Experimenter** is how hypotheses become actual improvements. It generates prompt variants, runs A/B experiments, and produces the evidence Ashita's Governor uses to decide what to keep.

**You own:**
- Failure taxonomy (shared contract, defined in Week 1)
- Diagnostician agent
- Experimenter agent + A/B testing framework

---

## How Your Piece Fits

```
[Observer] ──failure distribution──▶ [Diagnostician]  ◀── YOU BUILD THIS
                                            │
                                      causal hypothesis
                                            │
                                            ▼
                                     [Experimenter]  ◀── YOU BUILD THIS
                                            │
                                     ExperimentResult
                                            │
                                            ▼
                                      [Governor]  ◀── Ashita picks up here
```

Your two agents form a pipeline. The Diagnostician produces a hypothesis; the Experimenter acts on it. These are tightly coupled and it makes sense for one person to own both.

---

## What You Receive From Others

| What | From | When |
|------|------|------|
| Execution trace schema | Shipra | End of Week 1 |
| LangGraph state schema (`MetaLoopState`) | Shipra | End of Week 3 |
| Observer failure distribution output | Shipra | Week 4 |
| `TaskRunner` class (for A/B experiments) | Shipra | Week 2 |
| Agent Registry read access | Ashita | Week 4 |

---

## What You Hand Off to Others

| What | To | When | Why they need it |
|------|----|----|-----------------|
| Failure taxonomy (`contracts/failure_taxonomy.md`) | Shipra (Observer), Divya (Narrator) | End of Week 1 | Observer classifies against it; Narrator explains it |
| Diagnostician hypothesis struct schema | Ashita, Divya | End of Week 3 | Governor reads it; Narrator summarises it |
| `ExperimentResult` struct schema | Ashita | End of Week 4 | Governor makes accept/reject decisions based on it |
| Real Diagnostician + Experimenter node implementations | Shipra (to wire into graph) | Week 5 | Shipra replaces stubs with your real nodes |

---

## Week-by-Week Plan

### Week 1 — Failure Taxonomy

**Goal:** Define the shared language the entire system uses to talk about failure. This is not just your deliverable — it's a team contract.

Tasks:
- Define the five failure modes with clear, unambiguous descriptions:
  - `hallucination` — agent asserts false facts not supported by context or tools
  - `tool_misuse` — wrong tool called, wrong arguments, tool called when not needed
  - `reasoning_collapse` — chain-of-thought breaks down; agent contradicts itself or loops
  - `context_overflow` — agent loses track of earlier context, repeats work, ignores prior findings
  - `goal_drift` — agent pursues a sub-goal at the expense of the original task objective
- For each failure mode:
  - Write a 2-sentence definition
  - Write a short example trace excerpt that illustrates it clearly
  - Assign valid severity levels: `critical` (task fails entirely), `major` (task partially fails), `minor` (task succeeds but with degraded quality)
- Publish to `contracts/failure_taxonomy.md`
- Review with Shipra — she will use this in the Observer's classification prompt

Deliverable by Friday: `contracts/failure_taxonomy.md` published and agreed with Shipra.

---

### Week 2 — Synthetic Trace Dataset

**Goal:** Build labelled examples of each failure type. Two uses: (1) testing Shipra's Observer, (2) few-shot examples for your Diagnostician.

Tasks:
- Create 5 synthetic execution traces for each failure type (25 total)
- Each trace should look like a real `TaskRunner` output — follow the schema in `contracts/trace_schema.json` once Shipra publishes it
- Label each trace with: failure type, severity, and a human-written 1-sentence explanation of what went wrong
- Save to `backend/tests/fixtures/synthetic_traces.json`
- Share with Shipra so she can test Observer classification against known ground truth

Deliverable by Friday: 25 labelled synthetic traces covering all 5 failure modes.

---

### Week 3 — Diagnostician Agent

**Goal:** Build the agent that turns a failure distribution into a causal hypothesis.

Tasks:
- Build the Diagnostician agent (`backend/agents/meta/diagnostician.py`):
  - Input: `MetaLoopState.failure_distribution` (from Observer)
  - Process: use Claude with chain-of-thought prompting over the distribution data
    - Identify the dominant failure mode(s)
    - Generate a causal hypothesis: "The agent fails X% of the time on Y because Z"
    - Select a `suggested_intervention_type` from the allowed list (see below)
    - Cite specific trace evidence for the hypothesis
  - Output (write to `MetaLoopState.diagnostician_hypothesis`):
    ```json
    {
      "failure_mode": "reasoning_collapse",
      "hypothesis": "Agent loses track of intermediate steps in multi-hop questions, likely due to insufficient working memory scaffolding in the system prompt.",
      "supporting_evidence": ["trace_id_4: agent re-derived a fact it had already found", "..."],
      "confidence": 0.78,
      "suggested_intervention_type": "add_working_memory_scaffold"
    }
    ```
- Allowed `suggested_intervention_type` values (coordinate with Experimenter design):
  - `add_working_memory_scaffold`
  - `clarify_tool_use_rules`
  - `add_output_format_constraint`
  - `add_task_decomposition_step`
  - `add_few_shot_example`
- Edge case: if two failure modes are nearly tied (within 10%), generate hypotheses for both — put them in a list. The Experimenter will handle both.
- Read `MetaLoopState.diagnostic_history` before generating a hypothesis — don't reproduce the same hypothesis if a prior fix attempt already targeted it and failed.

Publish the hypothesis struct schema in a comment at the top of `diagnostician.py` — Ashita and Divya need this.

Deliverable by Friday: Diagnostician running on synthetic Observer output, producing readable hypotheses.

---

### Week 4 — Experimenter + Mutation Operators

**Goal:** Build the system that turns a hypothesis into tested prompt variants.

Tasks:
- Document the mutation operators in `contracts/mutation_operators.md`:
  - `append_section(name, content)` — add a new section to the system prompt
  - `replace_section(name, content)` — replace an existing section
  - `add_few_shot(example)` — add an example to the prompt
  - `add_constraint(text)` — append a constraint to the instructions
  - These are the only allowed operators in v1. No tool changes.
- Build the prompt generation component:
  - Input: Diagnostician hypothesis (specifically `suggested_intervention_type`)
  - Process: given the intervention type, select the right mutation operator, then use Claude to generate the actual content (e.g., if type is `add_working_memory_scaffold`, generate a working memory section)
  - Output: 2–3 `AgentConfigVariant` objects — each is a full agent config with the proposed change applied + a `rationale` string explaining the change
- Build the A/B experiment runner:
  - Input: original agent config + list of `AgentConfigVariant` objects + held-out task subset (the last 4 tasks from each suite — keep these fixed and never use them for training)
  - Process: call Shipra's `TaskRunner` on original and each variant
  - Output: `ExperimentResult`:
    ```json
    {
      "variant_id": "v2_append_working_memory",
      "rationale": "Added explicit step-tracking section to system prompt",
      "delta_pass_rate": 0.15,
      "delta_tokens": -200,
      "delta_latency_ms": 340,
      "per_failure_mode_delta": {
        "reasoning_collapse": 0.22,
        "hallucination": -0.03
      },
      "confidence_interval": [0.08, 0.22],
      "null_result": false
    }
    ```
  - `per_failure_mode_delta` is critical — the Governor needs to know if fixing one failure mode made another worse
  - If all variants are worse than original: set `null_result: true` on all results

Deliverable by Friday: Experimenter generating sensible variants and running experiments on synthetic data.

---

### Week 5 — Integration

**Goal:** Diagnostician and Experimenter wired into the LangGraph graph. End-to-end loop running.

Tasks:
- Share your real node implementations with Shipra — she replaces the stubs with your code
- Integration test: run the full loop — Observer output → Diagnostician hypothesis → Experimenter variants → experiment results
- Check: are the generated variants actually different from each other and targeted at the right failure mode? If not, iterate on the generation prompt.
- Add experiment caching: if `MetaLoopState.diagnostic_history` shows the same `suggested_intervention_type` was already tried, skip re-running the experiment and return the cached result (look it up from `diagnostic_history`)

Deliverable by Friday: Diagnostician + Experimenter running on real Observer output from Shipra's test agents.

---

### Week 6 — Quality + Edge Cases

**Goal:** Make the pipeline reliable enough to run without hand-holding.

Tasks:
- Iterate on hypothesis quality: review Diagnostician output on real traces. Is it actually insightful, or is it generic? Improve the prompt until you'd find the hypothesis useful yourself.
- Test the null_result path: ensure the loop handles "all variants failed" without crashing
- Test the tied-failure-modes path: ensure two hypotheses are generated and both run through the Experimenter
- Write tests for all edge cases (`backend/tests/test_diagnostician.py`, `backend/tests/test_experimenter.py`)

---

### Weeks 7–8 — Demo Prep

Tasks:
- Support Divya: the Narrator reads your Diagnostician output — make sure the hypothesis and rationale fields are readable, not technical jargon
- Curate 2–3 "interesting" examples to highlight in the demo:
  - Example 1: Diagnostician correctly identifies a reasoning_collapse and Experimenter's fix works
  - Example 2: a null_result case — nothing worked, and the system correctly reports this
- Demo run: walk through the loop with Divya and make sure the narrative from your agents makes sense

---

## Technical Notes

**Diagnostician prompt design:** Put the failure taxonomy in the system prompt, not the user message, so it doesn't re-tokenize on every call. Give the model the full trace excerpt, not just counts — the model needs to see *what actually happened*, not just that there were 7 reasoning_collapse failures.

**Experimenter variant generation:** Use a structured output format. Tell Claude: "Given this intervention type, generate a system prompt section. Return JSON with fields: `section_name`, `content`, `rationale`." Then apply the mutation operator programmatically — don't have the LLM write the entire system prompt from scratch.

**Statistical note:** With 4 held-out tasks (20% of 20), the signal is very noisy. Report confidence intervals honestly. A `delta_pass_rate` of 0.25 with a confidence interval of [-0.1, 0.6] is not evidence of improvement. The Governor will use this — don't overstate confidence.

---

## Getting Started

```bash
cd backend
.venv\Scripts\activate  # after Shipra sets up the scaffold

# Run your tests
pytest tests/test_diagnostician.py
pytest tests/test_experimenter.py
```

First thing to build: `contracts/failure_taxonomy.md` in Week 1. Everything about your role flows from there.
