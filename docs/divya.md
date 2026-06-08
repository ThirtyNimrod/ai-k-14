# Divya — Full-Stack: Narrator, API & Dashboard

## Your Role

You are the interface between the system and any human looking at it — both through the Narrator agent's written reports and through the dashboard that makes the meta-loop visible.

You also coordinate the team. On weekends you review PRs, merge what's clean, and post the next week's GitHub Issues. This is a second responsibility on top of your technical work, so plan your own implementation load accordingly.

**You own:**
- Narrator agent
- FastAPI API layer
- React dashboard

---

## How Your Piece Fits

```
[LangGraph loop exits] ──MetaLoopState──▶ [Narrator]  ◀── YOU BUILD THIS
                                                │
                                          improvement report
                                                │
                              ┌─────────────────┘
                              ▼
                         [FastAPI]  ◀── YOU BUILD THIS
                              │
                   REST + SSE endpoints
                              │
                              ▼
                        [React Dashboard]  ◀── YOU BUILD THIS
                              │
                    ┌─────────┴──────────┐
                    ▼                    ▼
            Agent Performance      Prompt Diff View
            (charts, radar,        (diff viewer,
             version history)       Narrator report)
```

---

## What You Receive From Others

| What | From | When |
|------|------|------|
| LangGraph `run_loop()` entrypoint | Shipra | Week 6 |
| `MetaLoopState` schema | Shipra | End of Week 3 |
| Failure taxonomy | Pratishtha | End of Week 1 |
| Diagnostician hypothesis struct | Pratishtha | End of Week 3 |
| `ExperimentResult` struct | Pratishtha | End of Week 4 |
| `GovernorDecision` struct | Ashita | End of Week 3 |
| Registry read methods | Ashita | Week 6 |
| Registry populated with real data | Ashita | Week 6 |

---

## What You Hand Off to Others

| What | To | When | Why they need it |
|------|----|----|-----------------|
| API spec (`contracts/api_spec.yaml`) | Everyone | End of Week 1 | Defines the backend/frontend contract |
| Diff output format requirements | Ashita | Week 2 | Registry diff method must match what `react-diff-viewer` expects |
| `contracts/` folder + stub files | Everyone | Week 1 | Shared location for all contracts |
| SSE streaming event format | Shipra | Week 6 | Graph emits events; frontend reads them |

---

## Week-by-Week Plan

### Week 1 — Contracts & Scaffolding

**Goal:** Create the shared `contracts/` folder, define the API spec, and set up both the FastAPI and React projects.

Tasks:
- Create the `contracts/` folder at the repo root with stub files:
  - `contracts/trace_schema.json` — stub, Shipra fills this in
  - `contracts/agent_config_schema.json` — stub, Shipra + Ashita fill this in
  - `contracts/task_schema.json` — stub, Ashita fills this in
  - `contracts/failure_taxonomy.md` — stub, Pratishtha fills this in
  - `contracts/mutation_operators.md` — stub, Pratishtha fills this in
  - `contracts/api_spec.yaml` — yours to define
- Write the API spec (`contracts/api_spec.yaml`) — OpenAPI 3.0 format. Define these endpoints:
  ```
  POST /loop/start                    body: {agent_id}
                                      returns: {run_id}

  GET  /loop/{run_id}/status          returns: {status, current_node, iteration}
  GET  /loop/{run_id}/stream          SSE stream of loop events (live trace panel)
  GET  /loop/{run_id}/report          returns: Narrator report (markdown string)

  GET  /agents                        returns: list of registered agent IDs
  GET  /agents/{agent_id}/history     returns: list of AgentConfig versions
  GET  /agents/{agent_id}/diff        query: ?v1=N&v2=M  returns: diff JSON
  GET  /agents/{agent_id}/performance returns: list of PerformanceSnapshot
  GET  /agents/{agent_id}/current     returns: current AgentConfig
  ```
- Set up FastAPI project scaffold in `backend/api/main.py`
- Set up React project scaffold: `npm create vite@latest frontend -- --template react-ts` then install `tailwindcss`, `recharts`, `react-diff-viewer`, `react-router-dom`

Deliverable by Friday: `contracts/` folder created with all stubs, API spec written, FastAPI and React scaffold committed.

**Team coordination this week:** Chase Shipra for trace schema by Thursday. Chase Pratishtha for failure taxonomy by Thursday. These feed into your Week 2 work.

---

### Week 2 — Narrator Agent

**Goal:** Build the agent that translates technical loop output into a human-readable improvement report.

Tasks:
- Build the Narrator agent (`backend/agents/meta/narrator.py`):
  - Input: full `MetaLoopState` at loop exit
  - Output: structured report with these sections:
    - **What failed** — dominant failure modes, rates, 1-2 illustrative trace excerpts
    - **What we diagnosed** — Diagnostician's hypothesis in plain English, the reasoning behind it
    - **What was tried** — the prompt variants generated, what each was targeting
    - **What worked** — accepted change, delta in performance, before/after description
    - **Current state** — how the agent compares now vs. when the loop started
    - **What's next** — remaining failure modes not yet addressed (if any)
  - Two audience modes (take `audience` as a parameter):
    - `engineer` — includes trace excerpts, token deltas, confidence intervals, prompt diff references
    - `executive` — summary only, no technical detail
  - Return a markdown string (the dashboard renders it)
- Handle the no-improvement case: if the Governor rejected all attempts (loop ran 5 iterations without accepting), the report should explain what was tried and why nothing worked — this is still a useful output
- Use Pratishtha's failure taxonomy for consistent terminology
- Write tests with synthetic `MetaLoopState` objects (`backend/tests/test_narrator.py`)

Deliverable by Friday: Narrator producing readable reports on synthetic state objects.

---

### Week 3 — Dashboard Shell

**Goal:** React app running with navigation, layout, and component structure in place. No real data yet — use hardcoded fixtures.

Tasks:
- Set up routing: `react-router-dom` with two routes:
  - `/performance` → `AgentPerformanceView`
  - `/diff` → `PromptDiffView`
- Build the shared layout: top nav with route links, agent selector dropdown (hardcoded options for now)
- Build the version history timeline component:
  - Horizontal timeline
  - Each node = one accepted config version
  - Clicking a node selects it (sets v1 for the diff view)
  - Show version number, timestamp, and a truncated rationale string
  - Use hardcoded fixture data for now
- Set up the fixture data file: `frontend/src/fixtures/demo_data.ts` — copy the shape from the API spec response formats

Deliverable by Friday: React app running (`npm run dev`), both routes navigable, version timeline visible with fixture data.

---

### Week 4 — Agent Performance View

**Goal:** The performance view is live with fixture data. Charts working.

Tasks:
- Line chart (Recharts `LineChart`):
  - X-axis: version number
  - Y-axis: pass rate (0–1)
  - One line per failure mode (5 lines total)
  - Tooltip showing exact values on hover
- Radar chart (Recharts `RadarChart`):
  - Shows failure mode breakdown
  - Two data sets: current version vs. previous version
  - Axes: the 5 failure mode types
- Version history panel (right sidebar):
  - Scrollable list of versions
  - Each entry: version number, timestamp, rationale string, accepted/rejected badge
- All three using `frontend/src/fixtures/demo_data.ts` for now

Deliverable by Friday: full Agent Performance view built with fixture data.

---

### Week 5 — Prompt Diff View + Narrator Panel

**Goal:** The diff view and report panel built. Dashboard is visually complete.

Tasks:
- Diff viewer component:
  - Use `react-diff-viewer` (or a lightweight custom implementation if it's too heavy)
  - Side-by-side view of two prompt versions
  - Line-level highlighting: green for added, red for removed
  - Version selectors: dropdown for v1, dropdown for v2
  - Wire to fixture data for now
- Narrator report panel (below the diff viewer):
  - Renders the Narrator's markdown report
  - Use `react-markdown` for rendering
  - Two toggle buttons: "Engineer view" and "Executive view"
  - Wire to fixture data for now
- Human-in-the-loop UI (optional but build the shell):
  - If `loop_status === "awaiting_approval"`, show a yellow banner with the proposed change summary and Approve/Reject buttons
  - These will wire to API endpoints in Week 6

Deliverable by Friday: full Prompt Diff view built with fixture data. Dashboard visually complete.

---

### Week 6 — Wire to Real Data

**Goal:** Replace fixtures with real API calls. The dashboard shows real data from the running loop.

Tasks:
- Build FastAPI route implementations in `backend/api/main.py`:
  - `POST /loop/start` — calls Shipra's `run_loop(agent_id)`, returns a `run_id`
  - `GET /loop/{run_id}/status` — reads `MetaLoopState.iteration_count` and current node
  - `GET /agents/{agent_id}/history` — calls `Registry.get_history()`
  - `GET /agents/{agent_id}/diff` — calls `Registry.diff()`
  - `GET /agents/{agent_id}/performance` — calls `PerformanceStore.get_all_snapshots()`
  - `GET /loop/{run_id}/report` — returns `MetaLoopState.narrator_report`
- SSE endpoint (`GET /loop/{run_id}/stream`):
  - Uses FastAPI's `EventSourceResponse` (or manual SSE with `StreamingResponse`)
  - The LangGraph graph needs to emit events at each node transition — coordinate with Shipra on the event format
  - Event format: `{event: "node_enter", data: {node: "observe", iteration: 2}}`
- Replace fixture data in the React app with API calls using `fetch` or `axios`
- Live trace panel: subscribe to the SSE stream, display the most recent event

Coordinate with Ashita this week — she needs to confirm the Registry methods are ready and populated with data before you wire the history/diff/performance endpoints.

Deliverable by Friday: dashboard showing real data from a running loop.

---

### Week 7 — Polish + Human-in-the-Loop

**Goal:** Production-quality UI. No rough edges.

Tasks:
- Loading states: every data-fetching component needs a skeleton or spinner
- Error states: if the API returns an error, show a readable message — not a blank screen or console error
- Empty states: if there's no version history yet, show "No versions yet — start a loop to see results"
- Human-in-the-loop: if Ashita has implemented `require_human_approval` mode, wire the Approve/Reject buttons to API endpoints
- Responsive layout: the dashboard should be usable on a 13" laptop screen
- Run through the golden path end-to-end: start a loop from the dashboard, watch the live trace panel, wait for completion, see the report and version history update

Deliverable by Friday: fully polished dashboard.

---

### Week 8 — Demo Prep

Tasks:
- Full demo run: start-to-finish walkthrough as if you're presenting to someone who has never seen the project
- Record a screen recording as backup (in case of live demo issues)
- Write a 5-minute demo script:
  1. Open dashboard, select Agent A1
  2. Show its current (broken) performance — radar chart shows reasoning_collapse dominant
  3. Start a loop — watch the live trace panel show Observer → Diagnostician → Experimenter → Governor
  4. Loop exits — show the Narrator report
  5. Switch to Prompt Diff view — show the accepted change
  6. Show the performance chart — pass rate went up, reasoning_collapse went down

---

## Technical Notes

**FastAPI + SSE:** Use `starlette`'s `EventSourceResponse` for SSE. The frontend uses the native `EventSource` browser API to subscribe. Keep the event payload small — just node name and iteration number. The frontend pulls full state via the status endpoint.

**React state management:** For v1, `useState` + `useEffect` is enough. Don't introduce Redux or Zustand unless you genuinely need shared state across disconnected components. You probably won't.

**Recharts:** Wrap charts in a `ResponsiveContainer` so they scale with the viewport. The `Radar` component requires a flat `dataKey` — structure your fixture data accordingly from the start.

**Narrator prompt design:** The Narrator's output is the face of the system. Spend time on the prompt. Give it a specific structure to follow (the six sections listed above), example phrasing for each section, and explicit instructions on the difference between engineer and executive modes. A good Narrator makes the system look smart even when the improvement was modest.

**API error handling:** Always return structured errors: `{detail: string, code: string}`. Never let FastAPI return raw Python exceptions to the frontend.

---

## Team Coordination Responsibilities

In addition to your own technical work, you manage the team rhythm:

**Monday:** Read everyone's weekly target posts. Flag if anyone's stated dependency has a mismatch with what another person is building.

**Wednesday:** Host the 30-minute sync. Come prepared with: (1) any mismatched interfaces you spotted, (2) anyone who hasn't posted a Monday update.

**Weekend:** Review all open PRs. Merge what's clean. For PRs needing changes, leave specific comments (not "this needs work" — "line 47: this should match the `AgentConfig` schema in `contracts/`"). Post next week's GitHub Issues — one issue per deliverable per person from the implementation plan.

**GitHub Projects:** You maintain the board. If issues are in the wrong column, move them. If a blocker label sits unresolved for 2 days, chase the relevant person.

---

## Getting Started

```bash
# Backend
cd backend
.venv\Scripts\activate
uvicorn api.main:app --reload

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

First thing to build in Week 1: create the `contracts/` folder with stub files and push it to main. Everyone needs that folder to exist before they can contribute their schemas.
