# Contributing to AgentMirror

## Prerequisites

| Tool | Version | Check |
|------|---------|-------|
| Python | 3.11+ | `python --version` |
| Node.js | 18+ | `node --version` |
| Git | any recent | `git --version` |
| Anthropic API key | — | get from Divya |

---

## First-Time Setup

### 1. Clone the repo

```bash
git clone https://github.com/ThirtyNimrod/ai-k-14.git
cd ai-k-14
```

### 2. Backend setup

```bash
cd backend

# Create a virtual environment
python -m venv .venv

# Activate it
# Windows:
.venv\Scripts\activate
# Mac/Linux:
source .venv/bin/activate

# Install dependencies (once requirements.txt exists)
pip install -r requirements.txt
```

### 3. Environment variables

Create a `.env` file in the `backend/` folder:

```
ANTHROPIC_API_KEY=your_key_here
```

Never commit this file. It is already in `.gitignore`.

### 4. Frontend setup

```bash
cd frontend
npm install
```

---

## Running the Project

### Backend (API server)

```bash
cd backend
uvicorn api.main:app --reload
```

API will be available at `http://localhost:8000`.
Auto-generated API docs at `http://localhost:8000/docs`.

### Frontend (dashboard)

```bash
cd frontend
npm run dev
```

Dashboard will be available at `http://localhost:5173`.

### Running tests

```bash
# Backend tests
cd backend
pytest

# Frontend tests
cd frontend
npm test
```

---

## Project Structure

```
ai-k-14/
├── backend/
│   ├── agents/
│   │   ├── object_level/       # Test agents (A1, A2)
│   │   └── meta/
│   │       ├── observer.py
│   │       ├── diagnostician.py
│   │       ├── experimenter.py
│   │       ├── governor.py
│   │       └── narrator.py
│   ├── graph/
│   │   └── meta_loop.py        # LangGraph state machine
│   ├── registry/
│   │   └── agent_registry.py   # Version store
│   ├── tasks/
│   │   ├── runner.py           # TaskRunner
│   │   └── suites/             # Task suite JSON files
│   ├── api/
│   │   └── main.py             # FastAPI app
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── views/
│   │   │   ├── AgentPerformance/
│   │   │   └── PromptDiff/
│   │   └── components/
│   ├── package.json
│   └── vite.config.ts
├── contracts/                  # Shared schemas — don't change without team discussion
│   ├── trace_schema.json
│   ├── agent_config_schema.json
│   ├── task_schema.json
│   ├── failure_taxonomy.md
│   ├── mutation_operators.md
│   └── api_spec.yaml
└── docs/
```

---

## Git Workflow

**Never push to `main` directly.** Work on a branch:

```bash
# Start new work
git checkout -b yourname/feature-description

# Stage and commit
git add backend/agents/meta/observer.py
git commit -m "feat: add Observer failure classification"

# Push and open a PR
git push origin yourname/feature-description
```

Branch naming: `yourname/brief-description`
Commit prefixes: `feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`

See [docs/workflow.md](docs/workflow.md) for the full PR template and review process.

---

## Working with Contracts

The files in `contracts/` are shared interfaces. All five schemas are locked at the end of Week 1.

**Do not change a contract file without:**
1. Raising it in the team group
2. Getting at least two people's explicit agreement
3. Updating all code that depends on that schema

Breaking a contract silently breaks other people's code.

---

## Code Style

**Python:**
- Format with `black` before committing: `black backend/`
- Type hints on all function signatures
- No bare `except:` — always catch specific exceptions
- Keep individual files under 300 lines — extract helpers when they grow

**TypeScript/React:**
- Format with `prettier` before committing: `npx prettier --write frontend/src/`
- No `any` types unless absolutely necessary and commented
- Components in their own folder with an `index.tsx` entry

---

## Adding a New Test Agent

Test agents live in `backend/agents/object_level/`. To add one:

1. Create a new file: `backend/agents/object_level/agent_name.py`
2. Implement the `BaseAgent` interface (defined in `backend/agents/base.py` once Shipra creates it)
3. Create a task suite: `backend/tasks/suites/agent_name_tasks.json` following `contracts/task_schema.json`
4. Register the agent in the TaskRunner
5. Write at least 5 test tasks with ground-truth answers

---

## Asking for Help

If you're stuck for more than 2 hours:
1. Check the relevant person's doc in `docs/` for their planned interfaces
2. Open a GitHub Issue tagged `question` and assign the relevant person
3. Message the team group with the issue link

Don't sit on a blocker. Label it `blocker` on GitHub Projects if it's stopping your week's work.
