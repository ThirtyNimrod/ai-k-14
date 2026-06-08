import { useState, useEffect } from 'react'

interface PerformanceSnapshot {
  agent_id: string
  version: number
  pass_rate: number
  failure_mode_breakdown: Record<string, { count: number; severity_dist: Record<string, number> }>
  task_suite_id: string
}

interface AgentConfig {
  agent_id: string
  version: number
  timestamp: string
  system_prompt: string
  tools: Array<{ name: string; description: string }>
  metadata: { rationale?: string }
}

interface DiffLine {
  line: number
  type: 'added' | 'removed' | 'unchanged'
  content: string
}

interface AgentDiffResponse {
  agent_id: string
  v1: number
  v2: number
  diff: DiffLine[]
  raw_diff: string
}

function App() {
  const [agents, setAgents] = useState<string[]>([])
  const [selectedAgent, setSelectedAgent] = useState<string>('agent_a1')
  const [currentConfig, setCurrentConfig] = useState<AgentConfig | null>(null)
  const [performanceHistory, setPerformanceHistory] = useState<PerformanceSnapshot[]>([])
  const [diffData, setDiffData] = useState<AgentDiffResponse | null>(null)
  const [runId, setRunId] = useState<string | null>(null)
  const [loopStatus, setLoopStatus] = useState<string>('idle')
  const [currentNode, setCurrentNode] = useState<string>('')
  const [iteration, setIteration] = useState<number>(0)
  const [sseEvents, setSseEvents] = useState<Array<{ time: string; event: string; msg: string }>>([])
  const [report, setReport] = useState<string>('')
  const [showRawDiff, setShowRawDiff] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  const BACKEND_URL = 'http://localhost:8000'

  // Fetch agents list on mount
  useEffect(() => {
    fetch(`${BACKEND_URL}/agents`)
      .then((res) => {
        if (!res.ok) throw new Error('Backend offline or unreachable')
        return res.json()
      })
      .then((data) => {
        setAgents(data)
        if (data.length > 0) setSelectedAgent(data[0])
        setApiError(null)
      })
      .catch((err) => {
        console.error(err)
        setApiError('FastAPI server is offline. Please make sure it is running on http://localhost:8000')
      })
  }, [])

  // Fetch agent details when selectedAgent changes
  useEffect(() => {
    if (!selectedAgent) return

    // Fetch Current Config
    fetch(`${BACKEND_URL}/agents/${selectedAgent}/current`)
      .then((res) => res.json())
      .then((data) => setCurrentConfig(data))
      .catch((err) => console.error(err))

    // Fetch Performance snapshots
    fetch(`${BACKEND_URL}/agents/${selectedAgent}/performance`)
      .then((res) => res.json())
      .then((data) => setPerformanceHistory(data))
      .catch((err) => console.error(err))

    // Fetch Diff (v1 vs v2)
    fetch(`${BACKEND_URL}/agents/${selectedAgent}/diff?v1=1&v2=2`)
      .then((res) => res.json())
      .then((data) => setDiffData(data))
      .catch((err) => console.error(err))
  }, [selectedAgent])

  // Trigger meta-loop
  const handleStartLoop = async () => {
    try {
      setLoopStatus('starting')
      setSseEvents([])
      setReport('')
      
      const res = await fetch(`${BACKEND_URL}/loop/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent_id: selectedAgent }),
      })
      
      if (!res.ok) throw new Error('Failed to start loop')
      const data = await res.json()
      const newRunId = data.run_id
      setRunId(newRunId)
      setLoopStatus('running')

      // Listen to SSE Stream
      const eventSource = new EventSource(`${BACKEND_URL}/loop/${newRunId}/stream`)
      
      eventSource.onmessage = (event) => {
        const payload = JSON.parse(event.data)
        const timestamp = new Date().toLocaleTimeString()
        
        if (payload.event === 'start') {
          setSseEvents((prev) => [...prev, { time: timestamp, event: 'START', msg: payload.message }])
        } else if (payload.event === 'node_enter') {
          setCurrentNode(payload.data.node)
          setIteration(payload.data.iteration)
          setSseEvents((prev) => [
            ...prev,
            { time: timestamp, event: 'NODE', msg: `Entering [${payload.data.node}] (Iteration ${payload.data.iteration})` }
          ])
        } else if (payload.event === 'complete') {
          setLoopStatus('completed')
          setSseEvents((prev) => [...prev, { time: timestamp, event: 'COMPLETE', msg: payload.message }])
          eventSource.close()
          
          // Fetch final report
          fetch(`${BACKEND_URL}/loop/${newRunId}/report`)
            .then((r) => r.json())
            .then((rData) => setReport(rData.report))
            .catch((err) => console.error('Error fetching report', err))
        }
      }

      eventSource.onerror = (err) => {
        console.error('SSE Error:', err)
        setLoopStatus('failed')
        eventSource.close()
      }
    } catch (err: any) {
      console.error(err)
      setLoopStatus('failed')
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-purple-600 selection:text-white">
      {/* Background radial effects */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,119,198,0.15),rgba(255,255,255,0))] pointer-events-none" />

      {/* Top Header */}
      <header className="relative border-b border-slate-800 bg-slate-900/60 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
              <span className="font-extrabold text-white text-lg tracking-wider">M</span>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white m-0 leading-none">AgentMirror</h1>
              <span className="text-xs text-purple-400 font-medium">Self-Improving Meta-Agent Dashboard</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 flex items-center gap-1.5 animate-pulse">
              <span className="h-1.5 w-1.5 rounded-full bg-yellow-400" />
              Mock Environment Active
            </span>
            {apiError ? (
              <span className="text-xs text-red-400 bg-red-950/40 px-3 py-1.5 border border-red-900/40 rounded-lg font-medium">
                Backend Offline
              </span>
            ) : (
              <span className="text-xs text-emerald-400 bg-emerald-950/40 px-3 py-1.5 border border-emerald-900/40 rounded-lg font-medium">
                Backend Connected
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 relative grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* API Connection Warning Alert */}
        {apiError && (
          <div className="col-span-full bg-red-950/30 border border-red-900/50 rounded-xl p-4 text-red-300 text-sm flex flex-col gap-1 shadow-lg shadow-red-950/20">
            <p className="font-semibold text-white">⚠️ Backend Connection Warning</p>
            <p>{apiError}</p>
            <code className="text-xs mt-2 bg-slate-900/80 p-2 rounded border border-slate-800 self-start text-red-200">
              cd backend && .venv\Scripts\activate && uvicorn api.main:app --reload
            </code>
          </div>
        )}

        {/* Column 1: Configuration and Execution control */}
        <section className="lg:col-span-1 flex flex-col gap-6">
          
          {/* Agent Selection Panel */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm">
            <h2 className="text-base font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <span className="p-1 rounded-md bg-purple-500/10 text-purple-400 text-sm">🤖</span>
              Active Target Agent
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-2 uppercase tracking-wider">Select Agent</label>
                <select
                  value={selectedAgent}
                  onChange={(e) => setSelectedAgent(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 transition cursor-pointer"
                >
                  {agents.length > 0 ? (
                    agents.map((id) => <option key={id} value={id}>{id}</option>)
                  ) : (
                    <>
                      <option value="agent_a1">agent_a1 (ReAct Q&A)</option>
                      <option value="agent_a2">agent_a2 (Tool Lookup)</option>
                    </>
                  )}
                </select>
              </div>

              {currentConfig && (
                <div className="pt-4 border-t border-slate-800 space-y-3">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-400">Current Version:</span>
                    <span className="font-mono bg-purple-950/40 text-purple-300 border border-purple-900/50 px-2 py-0.5 rounded">v{currentConfig.version}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-400">Tools:</span>
                    <span className="text-slate-200">{currentConfig.tools.map(t => t.name).join(', ')}</span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-400 mb-1">Rationale:</span>
                    <p className="text-xs text-slate-300 italic bg-slate-950/50 p-2.5 rounded-lg border border-slate-800">
                      "{currentConfig.metadata.rationale}"
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Loop Controller Panel */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm">
            <h2 className="text-base font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <span className="p-1 rounded-md bg-purple-500/10 text-purple-400 text-sm">🔄</span>
              Meta-Loop Execution
            </h2>
            <div className="space-y-5">
              <p className="text-xs text-slate-400 leading-relaxed">
                Trigger the self-improvement loop. This runs the Observer, Diagnostician, and Experimenter in the background to automatically identify and fix prompt issues.
              </p>

              <button
                onClick={handleStartLoop}
                disabled={loopStatus === 'starting' || loopStatus === 'running'}
                className={`w-full py-3 px-4 rounded-xl font-medium tracking-wide shadow-lg transition-all duration-300 flex items-center justify-center gap-2 ${
                  loopStatus === 'running' || loopStatus === 'starting'
                    ? 'bg-purple-900/30 text-purple-300 border border-purple-800/40 cursor-not-allowed'
                    : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-500/10 hover:shadow-purple-500/20 active:scale-95 cursor-pointer'
                }`}
              >
                {(loopStatus === 'starting' || loopStatus === 'running') && (
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-purple-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                )}
                {loopStatus === 'starting' && 'Starting Loop...'}
                {loopStatus === 'running' && 'Loop Running...'}
                {loopStatus === 'idle' && 'Start Improvement Loop'}
                {loopStatus === 'completed' && 'Restart Improvement Loop'}
                {loopStatus === 'failed' && 'Retry Improvement Loop'}
              </button>

              {loopStatus !== 'idle' && (
                <div className="space-y-3 pt-4 border-t border-slate-800">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-400">Loop Status:</span>
                    <span className={`font-semibold capitalize ${
                      loopStatus === 'completed' ? 'text-emerald-400' :
                      loopStatus === 'failed' ? 'text-red-400' : 'text-purple-400'
                    }`}>{loopStatus}</span>
                  </div>
                  {loopStatus === 'running' && (
                    <>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-400">Current Node:</span>
                        <span className="font-mono bg-slate-800 text-purple-300 px-2 py-0.5 rounded">{currentNode}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-400">Iteration:</span>
                        <span className="font-mono text-slate-200">{iteration} / 5</span>
                      </div>
                    </>
                  )}
                  {runId && (
                    <div className="text-[10px] text-slate-500 font-mono break-all bg-slate-950 p-2 rounded border border-slate-800">
                      Run ID: {runId}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Column 2 & 3 Tabs / Content sections */}
        <section className="lg:col-span-2 space-y-6">
          
          {/* Live Progress Logs Panel */}
          {sseEvents.length > 0 && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm">
              <h2 className="text-base font-semibold text-slate-200 mb-4 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-purple-500 animate-ping" />
                  Live Trace Panel (Stream)
                </span>
                <button
                  onClick={() => setSseEvents([])}
                  className="text-xs text-slate-400 hover:text-slate-200 transition bg-slate-800 px-2 py-1 rounded"
                >
                  Clear Logs
                </button>
              </h2>
              <div className="h-48 overflow-y-auto bg-slate-950 rounded-xl p-4 border border-slate-850 font-mono text-xs space-y-2.5">
                {sseEvents.map((evt, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 border-b border-slate-900 pb-1.5 last:border-0 last:pb-0">
                    <span className="text-slate-500">{evt.time}</span>
                    <span className={`px-1.5 py-0.5 rounded font-extrabold text-[10px] ${
                      evt.event === 'START' ? 'bg-indigo-950 text-indigo-400 border border-indigo-900/30' :
                      evt.event === 'COMPLETE' ? 'bg-emerald-950 text-emerald-400 border border-emerald-900/30' :
                      'bg-purple-950 text-purple-400 border border-purple-900/30'
                    }`}>{evt.event}</span>
                    <span className="text-slate-300">{evt.msg}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Performance curves & Failure mode breakdowns */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm">
            <h2 className="text-base font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <span className="p-1 rounded-md bg-purple-500/10 text-purple-400 text-sm">📊</span>
              Performance &amp; Failure Breakdown
            </h2>

            {performanceHistory.length === 0 ? (
              <p className="text-sm text-slate-400">Loading performance snapshots...</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {performanceHistory.map((snap) => (
                  <div key={snap.version} className="bg-slate-950/60 border border-slate-850 rounded-xl p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-3">
                        <span className="font-bold text-sm text-slate-200">Version {snap.version}</span>
                        <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
                          snap.pass_rate >= 0.75 ? 'bg-emerald-950 text-emerald-400 border border-emerald-900/30' : 'bg-red-950/40 text-red-400 border border-red-900/30'
                        }`}>
                          Pass Rate: {(snap.pass_rate * 100).toFixed(0)}%
                        </span>
                      </div>
                      <span className="text-[10px] uppercase text-slate-500 font-semibold tracking-wider block mb-2">Failure Breakdowns</span>
                      <div className="space-y-2.5">
                        {Object.entries(snap.failure_mode_breakdown).map(([mode, details]) => (
                          <div key={mode} className="text-xs">
                            <div className="flex justify-between text-slate-300 mb-1 text-[11px]">
                              <span className="font-mono">{mode}</span>
                              <span className="font-medium text-slate-400">{details.count} instances</span>
                            </div>
                            <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="bg-gradient-to-r from-purple-500 to-indigo-500 h-full rounded-full"
                                style={{ width: `${Math.min(details.count * 15, 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-4 border-t border-slate-900 pt-2 flex justify-between">
                      <span>Suite: {snap.task_suite_id}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Prompt Diff Viewer */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2">
                <span className="p-1 rounded-md bg-purple-500/10 text-purple-400 text-sm">📝</span>
                Prompt Version Diff
              </h2>
              <div className="flex items-center bg-slate-950 border border-slate-850 rounded-lg p-1">
                <button
                  onClick={() => setShowRawDiff(false)}
                  className={`text-xs px-3 py-1.5 rounded-md font-medium transition-all ${
                    !showRawDiff ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Visual Diff
                </button>
                <button
                  onClick={() => setShowRawDiff(true)}
                  className={`text-xs px-3 py-1.5 rounded-md font-medium transition-all ${
                    showRawDiff ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Raw Patch
                </button>
              </div>
            </div>

            {diffData ? (
              <div className="border border-slate-850 rounded-xl overflow-hidden bg-slate-950 text-xs font-mono">
                {showRawDiff ? (
                  <pre className="p-4 overflow-x-auto text-slate-300 leading-relaxed whitespace-pre">{diffData.raw_diff}</pre>
                ) : (
                  <div className="divide-y divide-slate-900">
                    {diffData.diff.map((line, index) => {
                      let bgColor = 'bg-transparent';
                      let textColor = 'text-slate-300';
                      let prefix = ' ';
                      if (line.type === 'added') {
                        bgColor = 'bg-emerald-950/40 text-emerald-300';
                        textColor = 'text-emerald-300';
                        prefix = '+';
                      } else if (line.type === 'removed') {
                        bgColor = 'bg-red-950/30 text-red-400';
                        textColor = 'text-red-400';
                        prefix = '-';
                      }

                      return (
                        <div key={index} className={`flex items-start py-1.5 px-4 gap-4 hover:bg-slate-900/20 transition-all ${bgColor}`}>
                          <span className="w-8 text-slate-600 text-right select-none">{line.line}</span>
                          <span className="w-4 select-none font-bold">{prefix}</span>
                          <span className={`flex-1 break-all whitespace-pre-wrap ${textColor}`}>{line.content}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-400">Loading prompt diff data...</p>
            )}
          </div>

          {/* Narrator report Markdown display */}
          {report && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm animate-fade-in">
              <h2 className="text-base font-semibold text-slate-200 mb-4 flex items-center gap-2">
                <span className="p-1 rounded-md bg-purple-500/10 text-purple-400 text-sm">📝</span>
                Narrator Improvement Report
              </h2>
              <div className="bg-slate-950 rounded-xl p-6 border border-slate-850 text-sm text-slate-300 space-y-4 prose prose-invert max-w-none">
                <div className="whitespace-pre-line leading-relaxed font-sans">{report}</div>
              </div>
            </div>
          )}

        </section>
      </main>

      <footer className="max-w-7xl mx-auto px-6 py-8 border-t border-slate-900 text-center text-xs text-slate-500 mt-12">
        <p>© 2026 AgentMirror System. Built for Meta-Agent Self-Improvement Loops.</p>
      </footer>
    </div>
  )
}

export default App
