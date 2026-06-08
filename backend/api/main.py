import asyncio
import logging
import uuid
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, Query, Path, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("agentmirror-api")

app = FastAPI(
    title="AgentMirror API",
    description="Backend API for AgentMirror self-improving meta-agent evaluation. NOTE: This server currently returns MOCK data for Week 1 testing.",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------

class LoopStartRequest(BaseModel):
    agent_id: str = Field(..., example="agent_a1")

class LoopStartResponse(BaseModel):
    run_id: uuid.UUID

class LoopStatusResponse(BaseModel):
    status: str
    current_node: str
    iteration: int

class LoopReportResponse(BaseModel):
    report: str

class AgentConfigMetadata(BaseModel):
    rationale: Optional[str] = None

class AgentConfig(BaseModel):
    agent_id: str
    version: int
    timestamp: datetime
    system_prompt: str
    tools: List[Dict[str, Any]]
    metadata: AgentConfigMetadata

class DiffLine(BaseModel):
    line: int
    type: str  # "added", "removed", "unchanged"
    content: str

class AgentDiffResponse(BaseModel):
    agent_id: str
    v1: int
    v2: int
    diff: List[DiffLine]
    raw_diff: str

class FailureModeBreakdownItem(BaseModel):
    count: int
    severity_dist: Dict[str, int]

class PerformanceSnapshot(BaseModel):
    agent_id: str
    version: int
    pass_rate: float
    failure_mode_breakdown: Dict[str, FailureModeBreakdownItem]
    task_suite_id: str

# Helper to inject Mock Header
def add_mock_header(response: Response):
    response.headers["X-Mock-Data"] = "true"
    logger.info("Serving mock data for request")

# ---------------------------------------------------------
# Endpoints
# ---------------------------------------------------------

@app.post("/loop/start", response_model=LoopStartResponse, status_code=201)
async def start_loop(request: LoopStartRequest, response: Response):
    """
    Start a new meta-loop run. (Returns a MOCK run_id)
    """
    add_mock_header(response)
    if request.agent_id not in ["agent_a1", "agent_a2"]:
        raise HTTPException(status_code=400, detail=f"Agent '{request.agent_id}' not found.")
    
    mock_run_id = uuid.uuid4()
    logger.info(f"Mock started loop for agent: {request.agent_id} with run_id: {mock_run_id}")
    return LoopStartResponse(run_id=mock_run_id)

@app.get("/loop/{run_id}/status", response_model=LoopStatusResponse)
async def get_loop_status(
    response: Response,
    run_id: uuid.UUID = Path(..., description="The ID of the loop run")
):
    """
    Get loop run status. (Returns MOCK status info)
    """
    add_mock_header(response)
    # Mocking status
    return LoopStatusResponse(
        status="running",
        current_node="experiment",
        iteration=2
    )

@app.get("/loop/{run_id}/stream")
async def stream_loop(
    run_id: uuid.UUID = Path(..., description="The ID of the loop run")
):
    """
    Stream loop execution events. (Returns MOCK SSE stream events)
    """
    logger.info(f"Client subscribed to SSE stream for run_id: {run_id}")
    
    async def event_generator():
        # Yield initial notification
        yield "data: {\"event\": \"start\", \"message\": \"Meta-loop initiated. Status: Mocking events.\"}\n\n"
        await asyncio.sleep(1.0)
        
        nodes = [
            ("run_agents", 1),
            ("observe", 1),
            ("diagnose", 1),
            ("experiment", 1),
            ("govern", 1),
            ("run_agents", 2),
            ("observe", 2),
            ("diagnose", 2),
            ("experiment", 2),
            ("govern", 2),
            ("narrate", 2)
        ]
        
        for node, iteration in nodes:
            yield f"data: {{\"event\": \"node_enter\", \"data\": {{\"node\": \"{node}\", \"iteration\": {iteration}}}}}\n\n"
            await asyncio.sleep(1.5)
            
        yield "data: {\"event\": \"complete\", \"message\": \"Meta-loop finished. Report generated.\"}\n\n"
        
    return StreamingResponse(event_generator(), media_type="text/event-stream")

@app.get("/loop/{run_id}/report", response_model=LoopReportResponse)
async def get_loop_report(
    response: Response,
    run_id: uuid.UUID = Path(..., description="The ID of the loop run")
):
    """
    Get Narrator report. (Returns MOCK Markdown report)
    """
    add_mock_header(response)
    mock_markdown = (
        "# AgentMirror Optimization Report\n\n"
        "## What failed\n"
        "- **Agent A1** showed high rate of `reasoning_collapse` failures (45% failure rate).\n"
        "- Tool misuse was also present but minor (10% rate).\n\n"
        "## What we diagnosed\n"
        "The agent lost track of its intermediate thoughts during multi-hop Q&A because "
        "it lacked step-by-step reasoning prompts, leading to loops.\n\n"
        "## What was tried\n"
        "We generated a prompt variant incorporating a structured scratchpad block: `v2_append_working_memory`.\n\n"
        "## What worked\n"
        "The variant `v2_append_working_memory` improved the pass rate by 25% on the evaluation set "
        "and was accepted by the Governor.\n"
    )
    return LoopReportResponse(report=mock_markdown)

@app.get("/agents", response_model=List[str])
async def list_agents(response: Response):
    """
    List registered agents. (Returns MOCK agent IDs)
    """
    add_mock_header(response)
    return ["agent_a1", "agent_a2"]

@app.get("/agents/{agent_id}/current", response_model=AgentConfig)
async def get_current_config(
    response: Response,
    agent_id: str = Path(..., description="Agent ID")
):
    """
    Get current agent configuration. (Returns MOCK active config)
    """
    add_mock_header(response)
    if agent_id not in ["agent_a1", "agent_a2"]:
        raise HTTPException(status_code=404, detail="Agent not found")
        
    return AgentConfig(
        agent_id=agent_id,
        version=2,
        timestamp=datetime.now(timezone.utc),
        system_prompt=(
            "You are a helpful assistant. Keep your intermediate working findings "
            "in a structured scratchpad block before outputting the final answer."
        ),
        tools=[
            {"name": "search", "description": "Search the database"},
            {"name": "lookup", "description": "Lookup direct keys"}
        ],
        metadata=AgentConfigMetadata(
            rationale="Added structured scratchpad block to improve reasoning continuity"
        )
    )

@app.get("/agents/{agent_id}/history", response_model=List[AgentConfig])
async def get_agent_history(
    response: Response,
    agent_id: str = Path(..., description="Agent ID")
):
    """
    Get agent configuration history. (Returns MOCK historical versions)
    """
    add_mock_header(response)
    if agent_id not in ["agent_a1", "agent_a2"]:
        raise HTTPException(status_code=404, detail="Agent not found")
        
    v1 = AgentConfig(
        agent_id=agent_id,
        version=1,
        timestamp=datetime(2026, 6, 8, 10, 0, 0, tzinfo=timezone.utc),
        system_prompt="You are a helpful assistant.",
        tools=[
            {"name": "search", "description": "Search the database"},
            {"name": "lookup", "description": "Lookup direct keys"}
        ],
        metadata=AgentConfigMetadata(
            rationale="Initial baseline system prompt configuration"
        )
    )
    
    v2 = AgentConfig(
        agent_id=agent_id,
        version=2,
        timestamp=datetime(2026, 6, 8, 11, 30, 0, tzinfo=timezone.utc),
        system_prompt=(
            "You are a helpful assistant. Keep your intermediate working findings "
            "in a structured scratchpad block before outputting the final answer."
        ),
        tools=[
            {"name": "search", "description": "Search the database"},
            {"name": "lookup", "description": "Lookup direct keys"}
        ],
        metadata=AgentConfigMetadata(
            rationale="Added structured scratchpad block to improve reasoning continuity"
        )
    )
    
    return [v1, v2]

@app.get("/agents/{agent_id}/diff", response_model=AgentDiffResponse)
async def get_agent_diff(
    response: Response,
    agent_id: str = Path(..., description="Agent ID"),
    v1: int = Query(..., description="Baseline version"),
    v2: int = Query(..., description="Target version")
):
    """
    Get diff between two configurations. (Returns MOCK diff lines & unified patch format)
    """
    add_mock_header(response)
    if agent_id not in ["agent_a1", "agent_a2"]:
        raise HTTPException(status_code=404, detail="Agent not found")
        
    mock_diff_lines = [
        DiffLine(line=1, type="unchanged", content="You are a helpful assistant."),
        DiffLine(line=2, type="added", content="Keep your intermediate working findings"),
        DiffLine(line=3, type="added", content="in a structured scratchpad block before outputting the final answer.")
    ]
    
    mock_raw_diff = (
        "--- version 1\n"
        "+++ version 2\n"
        "@@ -1,1 +1,3 @@\n"
        " You are a helpful assistant.\n"
        "+Keep your intermediate working findings\n"
        "+in a structured scratchpad block before outputting the final answer.\n"
    )
    
    return AgentDiffResponse(
        agent_id=agent_id,
        v1=v1,
        v2=v2,
        diff=mock_diff_lines,
        raw_diff=mock_raw_diff
    )

@app.get("/agents/{agent_id}/performance", response_model=List[PerformanceSnapshot])
async def get_agent_performance(
    response: Response,
    agent_id: str = Path(..., description="Agent ID")
):
    """
    Get performance history. (Returns MOCK performance metrics over version history)
    """
    add_mock_header(response)
    if agent_id not in ["agent_a1", "agent_a2"]:
        raise HTTPException(status_code=404, detail="Agent not found")
        
    s1 = PerformanceSnapshot(
        agent_id=agent_id,
        version=1,
        pass_rate=0.55,
        failure_mode_breakdown={
            "reasoning_collapse": FailureModeBreakdownItem(count=6, severity_dist={"critical": 4, "major": 2}),
            "hallucination": FailureModeBreakdownItem(count=2, severity_dist={"major": 2}),
            "tool_misuse": FailureModeBreakdownItem(count=1, severity_dist={"minor": 1})
        },
        task_suite_id="hotpotqa_20_v1"
    )
    
    s2 = PerformanceSnapshot(
        agent_id=agent_id,
        version=2,
        pass_rate=0.80,
        failure_mode_breakdown={
            "reasoning_collapse": FailureModeBreakdownItem(count=2, severity_dist={"major": 2}),
            "hallucination": FailureModeBreakdownItem(count=1, severity_dist={"minor": 1}),
            "tool_misuse": FailureModeBreakdownItem(count=1, severity_dist={"minor": 1})
        },
        task_suite_id="hotpotqa_20_v1"
    )
    
    return [s1, s2]
