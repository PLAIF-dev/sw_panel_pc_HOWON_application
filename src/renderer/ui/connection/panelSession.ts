import { connectionError, formatServerVersion, HttpResponseError, type PanelApi, type ParameterChange, type RecipeCommand } from './panelApi'
import type { PanelHubs } from './panelTransport'
import { createClientAccess } from './clientAccess'
import { canCommand } from './recipeCommands'
import { createRobotStateMonitor } from './robotStateMonitor'
import { withTimeout } from './withTimeout'
import { initialConnection, type RecipeRunDisplay, type ServerConnectionSnapshot } from '../serverConnectionStore'

type RunEvent = { recipe?: { recipeId?: string }; endReason?: string; paused?: boolean }

const runEvents: Record<string, (event: RunEvent) => RecipeRunDisplay> = {
  RecipePaused: () => 'paused',
  RecipeResumed: () => 'running',
  RecipeStreamPaused: () => 'streamPaused',
  RecipeStopPending: () => 'stopRequested',
  RecipeStopFailed: (event) => event.paused ? 'paused' : 'stopFailed',
  RecipeStopped: () => 'stopped',
  RecipeRunCompleted: (event) => {
    if (event.endReason === 'userStopped') return 'stopped'
    return event.endReason === 'error' ? 'failed' : 'completed'
  },
}

export type PanelSession = {
  start: () => void
  selectRecipe: (recipeId: string | null) => void
  refreshRecipes: () => Promise<void>
  executeCommand: (action: RecipeCommand, recipeId: string, speed?: number) => Promise<void>
  readParameters: (recipeId: string, signal?: AbortSignal) => ReturnType<PanelApi['runtimeParameters']>
  saveParameters: (recipeId: string, changes: ParameterChange[]) => Promise<PromiseSettledResult<void>[]>
  close: () => Promise<void>
}

type PanelSessionDependencies = {
  api: PanelApi
  hubs: PanelHubs
  abort: AbortController
}

export function createPanelSession(
  { api, hubs, abort }: PanelSessionDependencies,
  publish: (snapshot: Partial<ServerConnectionSnapshot>) => void,
): PanelSession {
  const hub = hubs.run
  const subscriptions = new Set<string>()
  const eventRuns = new Map<string, { state: RecipeRunDisplay; revision: number }>()
  const terminal = new Set<RecipeRunDisplay>(['completed', 'stopped', 'failed'])
  let runningSnapshot: ServerConnectionSnapshot['runs'] = null
  let revision = 0
  let selected: string | null = null
  let apiConnected = false
  let attempted = false
  let generation = 0
  let hubGeneration = 0
  let snapshot = initialConnection
  let command: RecipeCommand | null = null
  let parameterWrite: Promise<PromiseSettledResult<void>[]> | null = null
  const access = createClientAccess(hubs.clientAccess, hubs.clientId, () => api.leaveClientAccess(hubs.clientId), (state, position) => {
    if (apiConnected) report({ access: state, accessPosition: position })
  })
  const robotState = createRobotStateMonitor(hubs.robotState, () => api.proxyStatus(), (proxy) => {
    if (apiConnected) report({ proxy })
  })

  function report(update: Partial<ServerConnectionSnapshot>) {
    if (abort.signal.aborted) return
    snapshot = { ...snapshot, ...update }
    publish(update)
  }

  function reportRuns() {
    if (!eventsOnline || !runningSnapshot) return
    const runs = new Map(runningSnapshot)
    for (const [id, { state }] of eventRuns) runs.set(id, state)
    report({ runs })
  }

  for (const [name, toState] of Object.entries(runEvents)) {
    hub.on(name, (event: RunEvent) => {
      const id = event?.recipe?.recipeId
      if (!id || !apiConnected || abort.signal.aborted) return
      const state = toState(event)
      eventRuns.set(id, { state, revision: ++revision })
      if (terminal.has(state) && snapshot.restoreSpeed?.recipeId === id) report({ restoreSpeed: null })
      reportRuns()
    })
  }

  let eventsOnline = false
  let eventsGeneration = 0
  let modeRevision = 0
  let releaseEvents: (() => void) | undefined
  let verifying: Promise<void> | undefined
  let runSync: Promise<void> | undefined
  let runSyncQueued = false
  let catalogSync: Promise<void> | undefined
  let modeError: string | null = null
  let runError: string | null = null
  let recovery: ReturnType<typeof setTimeout> | undefined
  let connectionGeneration = 0

  function reportSyncError(scope: 'mode' | 'run', error: string | null) {
    if (scope === 'mode') modeError = error
    else runError = error
    report({ runtimeError: modeError ?? runError })
  }

  function scheduleRecovery() {
    if (recovery !== undefined || abort.signal.aborted) return
    recovery = setTimeout(() => {
      recovery = undefined
      if (!apiConnected) {
        void verifyApi()
        return
      }
      if (hub.state === 'Disconnected') void startRunHub()
      if (eventsOnline && snapshot.mode === null) void readMode()
      if (eventsOnline && hub.state === 'Connected' && snapshot.runs === null) void syncRuns()
    }, 3000)
  }

  function clearRunState() {
    generation++
    eventRuns.clear()
    runningSnapshot = null
    report({ runs: null, restoreSpeed: null })
  }

  function hubLost() {
    hubGeneration++
    subscriptions.clear()
    clearRunState()
    report({ subscribedRecipes: new Set() })
  }

  hub.onreconnecting(() => {
    if (abort.signal.aborted) return
    hubLost()
    report({ hubState: 'reconnecting', hubMessage: 'Run Hub 미연결 (재연결 시도 중)' })
  })
  hub.onreconnected(() => {
    if (!apiConnected || abort.signal.aborted) return
    report({ hubState: 'connected', hubMessage: 'Run Hub 연결됨' })
    void syncRuns()
  })
  hub.onclose((error) => {
    if (abort.signal.aborted || !apiConnected) return
    hubLost()
    report({ hubState: 'disconnected', hubMessage: error ? connectionError(error) : '실시간 연결 종료' })
    scheduleRecovery()
  })

  async function startRunHub() {
    if (!apiConnected || abort.signal.aborted || hub.state !== 'Disconnected') return
    report({ hubState: 'connecting', hubMessage: 'Run Hub 미연결 (연결 시도 중)' })
    try {
      await hub.start()
      if (!apiConnected || abort.signal.aborted) return
      report({ hubState: 'connected', hubMessage: 'Run Hub 연결됨' })
      await syncRuns()
    } catch (error) {
      if (!apiConnected || abort.signal.aborted) return
      report({ hubState: 'disconnected', hubMessage: connectionError(error) })
      scheduleRecovery()
    }
  }

  function watchRecipeEvents() {
    releaseEvents = hubs.recipeEvents.subscribe({
      onOpen() {
        if (!apiConnected || abort.signal.aborted) return
        eventsOnline = true
        void readMode()
        void syncRuns()
      },
      onUnavailable() {
        if (!apiConnected || abort.signal.aborted || !eventsOnline) return
        eventsOnline = false
        eventsGeneration++
        clearRunState()
        report({ mode: null })
        void verifyApi()
      },
      onModeChanged(mode) {
        if (!eventsOnline || abort.signal.aborted) return
        if (mode === null) {
          void readMode()
          return
        }
        modeRevision++
        report({ mode })
        reportSyncError('mode', null)
      },
      onRunStarted(recipeId) {
        if (!eventsOnline || abort.signal.aborted) return
        // A new execution may reuse the ID of a recipe whose previous run has ended.
        const prior = recipeId ? eventRuns.get(recipeId) : undefined
        if (recipeId && prior && terminal.has(prior.state)) eventRuns.delete(recipeId)
        generation++
        runningSnapshot = null
        // Keep start controls locked until the authoritative running list is read.
        report({ runs: null })
        void syncRuns()
      },
    })
  }

  async function readMode() {
    if (!eventsOnline || abort.signal.aborted) return
    const epoch = eventsGeneration
    const atRequest = modeRevision
    const isCurrent = () => eventsOnline && !abort.signal.aborted && epoch === eventsGeneration && atRequest === modeRevision
    try {
      const mode = await api.controlMode()
      if (!isCurrent()) return
      modeRevision++
      report({ mode })
      reportSyncError('mode', null)
    } catch (error) {
      if (!isCurrent()) return
      report({ mode: null })
      reportSyncError('mode', connectionError(error))
      checkHttpFailure(error)
      scheduleRecovery()
    }
  }

  function canSyncRuns() {
    return apiConnected && eventsOnline && hub.state === 'Connected' && !abort.signal.aborted
  }

  async function readRuns() {
    const epoch = generation
    const subscriptionGeneration = hubGeneration
    const isCurrent = () => canSyncRuns() && epoch === generation
    const atRequest = revision
    let running: Awaited<ReturnType<PanelApi['running']>>
    try {
      running = await api.running()
    } catch (error) {
      if (!isCurrent()) return
      runningSnapshot = null
      report({ runs: null })
      reportSyncError('run', connectionError(error))
      checkHttpFailure(error)
      scheduleRecovery()
      return
    }
    if (!isCurrent()) return
    const active = new Map<string, RecipeRunDisplay>(running.map(({ recipeId, state }) => [recipeId, state]))
    for (const [id, event] of eventRuns) {
      if (event.revision <= atRequest && !terminal.has(event.state)) eventRuns.delete(id)
    }
    runningSnapshot = active
    if (snapshot.restoreSpeed && !command && active.get(snapshot.restoreSpeed.recipeId) !== 'paused') {
      report({ restoreSpeed: null })
    }
    reportRuns()
    reportSyncError('run', null)

    const desired = new Set(active.keys())
    if (selected) desired.add(selected)
    try {
      for (const id of desired) {
        if (!isCurrent()) return
        if (subscriptions.has(id)) continue
        await withTimeout(hub.invoke('SubscribeRecipe', id), 5000)
        // SSE can close without closing the Run Hub. Keep track of its actual memberships.
        if (hub.state === 'Connected' && subscriptionGeneration === hubGeneration) subscriptions.add(id)
        if (!isCurrent()) return
        runSyncQueued = true
      }
      for (const id of subscriptions) {
        if (!isCurrent()) return
        if (desired.has(id)) continue
        await withTimeout(hub.invoke('UnsubscribeRecipe', id), 5000)
        if (hub.state === 'Connected' && subscriptionGeneration === hubGeneration) subscriptions.delete(id)
      }
      if (isCurrent()) report({ subscribedRecipes: new Set(subscriptions) })
    } catch {
      if (isCurrent()) await hub.stop()
    }
  }

  function syncRuns(): Promise<void> {
    if (!canSyncRuns()) return Promise.resolve()
    runSyncQueued = true
    runSync ??= (async () => {
      while (runSyncQueued && canSyncRuns()) {
        runSyncQueued = false
        await readRuns()
      }
    })().finally(() => { runSync = undefined })
    return runSync
  }

  function refreshRecipes(): Promise<void> {
    if (!apiConnected || abort.signal.aborted) return Promise.resolve()
    const epoch = connectionGeneration
    const isCurrent = () => apiConnected && !abort.signal.aborted && epoch === connectionGeneration
    catalogSync ??= api.recipes().then(
      (recipes) => { if (isCurrent()) report({ recipes, recipesError: null }) },
      (error: unknown) => {
        if (!isCurrent()) return
        report({ recipesError: connectionError(error) })
        checkHttpFailure(error)
      },
    ).finally(() => { if (epoch === connectionGeneration) catalogSync = undefined })
    return catalogSync
  }

  function checkHttpFailure(error: unknown) {
    if (error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')) void verifyApi()
  }

  function verifyApi(): Promise<void> {
    if (abort.signal.aborted) return Promise.resolve()
    verifying ??= connectApi().finally(() => { verifying = undefined })
    return verifying
  }

  async function connectApi() {
    if (!apiConnected) report({
      state: attempted ? 'reconnecting' : 'connecting',
      message: attempted ? '저장된 주소로 재연결 시도 중' : 'API 서버 확인 중',
    })
    try {
      const version = await api.version()
      if (abort.signal.aborted) return
      const wasOnline = apiConnected
      apiConnected = true
      attempted = true
      report({ state: 'connected', message: `API 서버 연결됨 · ${formatServerVersion(version)}` })
      if (wasOnline) return
      access.start()
      robotState.start()
      watchRecipeEvents()
      void startRunHub()
      void refreshRecipes()
    } catch (error) {
      if (abort.signal.aborted) return
      attempted = true
      apiConnected = false
      connectionGeneration++
      catalogSync = undefined
      eventsOnline = false
      eventsGeneration++
      releaseEvents?.()
      releaseEvents = undefined
      hubLost()
      modeError = runError = null
      report({ ...initialConnection, command, message: `${connectionError(error)} · 설정에서 주소를 확인하세요` })
      await Promise.allSettled([hub.stop(), access.stop(), robotState.stop()])
      scheduleRecovery()
    }
  }

  return {
    start() {
      void verifyApi()
    },
    selectRecipe(recipeId) {
      if (selected === recipeId || abort.signal.aborted) return
      selected = recipeId
      void syncRuns()
    },
    refreshRecipes,
    async executeCommand(action, recipeId, requestedSpeed) {
      if (command || abort.signal.aborted || selected !== recipeId || !canCommand(snapshot, recipeId, action)) return
      command = action
      report({ command, commandError: null })
      try {
        const confirmedSpeed = snapshot.restoreSpeed?.recipeId === recipeId ? snapshot.restoreSpeed.value : undefined
        let beforePause: number | undefined
        if (action === 'pause') beforePause = await api.globalSpeed().catch(() => undefined)
        const speed = action === 'resume' ? requestedSpeed ?? confirmedSpeed : action === 'stop' ? confirmedSpeed ?? 0 : undefined
        if (action === 'resume' && (speed === undefined || !Number.isFinite(speed) || speed <= 0 || speed > 1)) {
          throw new Error('재개 속도는 0 초과 1 이하로 입력하세요')
        }
        if (abort.signal.aborted || selected !== recipeId || !canCommand(snapshot, recipeId, action)) {
          throw new Error('연결 또는 실행 상태가 변경되었습니다')
        }
        await api.command(action, recipeId, access.clientId, speed)
        if (action === 'pause' && beforePause !== undefined && beforePause > 0) {
          report({ restoreSpeed: { recipeId, value: beforePause } })
        } else if (action !== 'pause') {
          report({ restoreSpeed: null })
        }
      } catch (error) {
        report({ commandError: connectionError(error) })
        checkHttpFailure(error)
        if (error instanceof HttpResponseError && error.status === 409) void readMode()
        if (error instanceof HttpResponseError && error.status === 404) void refreshRecipes()
      } finally {
        await syncRuns()
        command = null
        report({ command: null })
      }
    },
    async readParameters(recipeId, signal) {
      await parameterWrite
      if (abort.signal.aborted || !apiConnected) throw new Error('API 서버 연결을 확인해 주세요')
      try {
        return await api.runtimeParameters(recipeId, signal)
      } catch (error) {
        checkHttpFailure(error)
        throw error
      }
    },
    async saveParameters(recipeId, changes) {
      if (abort.signal.aborted || !apiConnected || snapshot.access !== 'active' || selected !== recipeId) {
        throw new Error('API 서버 연결과 접속 슬롯을 확인해 주세요')
      }
      if (parameterWrite) throw new Error('이전 파라미터 저장이 진행 중입니다')
      parameterWrite = Promise.allSettled(changes.map((change) => api.saveParameter(recipeId, change, access.clientId)))
      try {
        const results = await parameterWrite
        for (const result of results) if (result.status === 'rejected') checkHttpFailure(result.reason)
        return results
      } finally {
        parameterWrite = null
      }
    },
    async close() {
      abort.abort()
      clearTimeout(recovery)
      releaseEvents?.()
      for (const name of Object.keys(runEvents)) hub.off(name)
      if (hub.state === 'Connected') {
        await withTimeout(Promise.allSettled(
          [...subscriptions].map((id) => hub.send('UnsubscribeRecipe', id)),
        ), 500).catch(() => undefined)
      }
      subscriptions.clear()
      await Promise.all([hub.stop(), access.stop(true), robotState.stop()])
    },
  }
}
