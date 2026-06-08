# Team Workflow

## People

| Name | Role | GitHub handle |
|------|------|---------------|
| Divya | Full-Stack (Narrator, API, Dashboard) | *(add handle)* |
| Shipra | Backend — Infrastructure & Observer | *(add handle)* |
| Pratishtha | Backend — Diagnosis & Experimentation | *(add handle)* |
| Ashita | Backend — Governance & Persistence | *(add handle)* |

---

## Weekly Rhythm

The loop is 8 weeks. Within each week:

**Monday**
Each person posts in the team group:
> "This week I'm building [X]. I need [Y] from [person] by [day]. Blockers: [none / describe]."

This is one paragraph, not a meeting. Do it async.

**Wednesday**
30-minute sync (call or voice note round). The only agenda:
- Is anyone blocked?
- Are any interfaces mismatched?

This is the catch-everything-before-it-compounds moment. Wednesday means there are still 2 days to fix a problem before Friday.

**Friday**
Everyone opens a pull request against `main` with their week's work — even if it's not fully mergeable yet. The PR description should explain what's done, what's not, and what you need reviewed.

**Weekend (Divya)**
- Reviews all PRs
- Merges what's clean
- Leaves comments on what needs changes
- Posts Week N+1 task issues on GitHub Projects for everyone

---

## Git Conventions

### Branching

```
main                    ← always deployable / demo-ready
└── shipra/week-1-setup
└── shipra/week-2-task-runner
└── pratishtha/week-2-taxonomy
└── pratishtha/week-3-diagnostician
└── ashita/week-2-registry
└── divya/week-3-dashboard-shell
```

Branch naming: `yourname/brief-description`

Never push directly to `main`. Always work on a branch and open a PR.

### Commits

Use conventional commit prefixes:

| Prefix | Use for |
|--------|---------|
| `feat:` | new functionality |
| `fix:` | bug fix |
| `test:` | adding or fixing tests |
| `docs:` | documentation only |
| `refactor:` | code change with no behaviour change |
| `chore:` | config, tooling, setup |

Examples:
```
feat: add Observer failure classification
fix: handle empty trace batch in Observer
test: add unit tests for trace schema validation
docs: update Shipra's week 3 notes
```

### Pull Requests

PR title: same format as commit (e.g. `feat: implement LangGraph stub graph`)

PR description template — use this every time:

```markdown
## What this does
[1-3 sentences]

## How to test it
[specific command or steps]

## Dependencies
- Requires: [list any merged PRs or branches this depends on]
- Blocks: [list anyone waiting on this]

## Status
- [ ] Core implementation done
- [ ] Tests written
- [ ] Linked to GitHub issue #XX
```

---

## GitHub Projects (Tracking)

We use the GitHub Projects board on this repo. Access it at the Projects tab.

**Columns:** `Backlog → In Progress → In Review → Done`

**How issues work:**
- One issue per weekly deliverable (Divya creates these on weekends)
- Issues are assigned to the responsible person
- When you start work, move the issue to `In Progress`
- When you open a PR, link it to the issue with `closes #XX` in the PR description — it moves to `In Review` automatically
- When the PR is merged, it moves to `Done` automatically

**Labels:**
- `shipra`, `pratishtha`, `ashita`, `divya` — who owns it
- `week-1` through `week-8` — which sprint
- `blocker` — blocks someone else, needs urgent attention
- `integration` — involves multiple people's code

If something is a blocker, label it `blocker` and message the team immediately. Don't wait for Wednesday.

---

## Communication

- **GitHub Issues/PRs** — all technical discussion lives here. Not WhatsApp, not DMs.
- **Team group** — Monday posts, Wednesday sync, quick questions only
- **Blockers** — raise them the moment you hit them. A blocker on Monday costs 1 day. The same blocker on Thursday costs the whole week.

---

## Week 1 Special: Contracts Week

Week 1 is different from all other weeks. Everyone works on shared contracts before splitting off.

**What gets decided:**
- Python version, dependency manager, repo folder structure
- Execution trace JSON schema
- Agent config JSON schema
- Task suite item format
- Failure taxonomy (5 types + severities)
- Prompt mutation operators list
- OpenAPI spec for FastAPI ↔ React

**How it works:**
- Divya creates a `contracts/` folder and stub files
- Pratishtha owns the failure taxonomy file
- Shipra owns the trace schema and agent config schema
- Ashita owns the task schema and Registry data model design
- Divya owns the API spec
- Everyone reviews everything before it's locked
- Contracts are locked by end of Week 1 Friday. After that, changes require a team discussion.

Changing a contract after it's locked is expensive — it breaks other people's code. Treat these files like a public API.

---

## Code Review Guidelines

When reviewing a PR:
- Run the code. Don't review on reading alone.
- Check that the interface matches the contract in `contracts/`
- Check that new code has at least a basic test
- Approve with a comment, not just a click

When receiving a review:
- Address all comments before re-requesting review
- Reply to each comment — either "done" or an explanation if you disagree

---

## Environment

Everyone should have:
- Python 3.11+
- Node 18+
- An Anthropic API key (ask Divya for the shared dev key)
- Git configured with your name and email

See [CONTRIBUTING.md](../CONTRIBUTING.md) for full setup steps.
