import { messages } from '../../../shared/ko-KR'
import { fieldMapping, type FieldMapping } from './fieldSignals'
import { createFieldSignalMonitor } from './fieldSignalMonitor'
import { createRecipePhaseMonitor } from './recipePhaseMonitor'
import { connectionError, formatServerVersion, HttpResponseError, type ControlMode, type PanelApi, type ParameterChange, type ParameterScope, type RecipeCommand } from './panelApi'
import type { PanelHubs } from './panelTransport'
import { createClientAccess } from './clientAccess'
import { canCommand, controlManagerUnavailableReason, controlModeBlock, getActiveRuns, handGuideUnavailableReason, isActiveRun, magnetUnavailableReason } from './recipeCommands'
import { createMagnetOutputMonitor, type RobotArm } from './magnetFeedback'
import { createRobotStateMonitor } from './robotStateMonitor'
import { withTimeout } from './withTimeout'
import { initialConnection, type RecipeRunDisplay, type RuntimeParameterUpdate, type ServerConnectionSnapshot } from '../serverConnection'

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
  changeControlMode: (mode: ControlMode) => Promise<void>
  setControlManagerEnabled: (enabled: boolean) => Promise<void>
  toggleHandGuide: () => Promise<void>
  setMagnet: (arm: RobotArm, enabled: boolean) => Promise<void>
  applySpeed: (recipeId: string, speed: number) => Promise<void>
  executeCommand: (action: RecipeCommand, recipeId: string, resumeSpeed?: number) => Promise<void>
  dismissRunStartError: () => void
  readProductionSummary: PanelApi['readProductionSummary']
  readDailyStatistics: PanelApi['readDailyStatistics']
  readRecentWork: PanelApi['readRecentWork']
  readParameters: (recipeId: string, scope: ParameterScope, signal?: AbortSignal) => Promise<{ parameters: Awaited<ReturnType<PanelApi['recipeParameters']>>; revision: number }>
  saveParameters: (recipeId: string, scope: ParameterScope, changes: ParameterChange[]) => Promise<PromiseSettledResult<void>[]>
  close: () => Promise<void>
}

type PanelSessionDependencies = {
  api: PanelApi
  hubs: PanelHubs
  abort: AbortController
  mapping?: FieldMapping
}

function isValidRunSpeed(speed: number | null | undefined): speed is number {
  return typeof speed === 'number' && Number.isFinite(speed) && speed >= 0.01 && speed <= 1
}

export function createPanelSession(
  { api, hubs, abort, mapping = fieldMapping }: PanelSessionDependencies,
  publish: (snapshot: ServerConnectionSnapshot) => void,
): PanelSession {
  const hub = hubs.run
  const subscriptions = new Set<string>()
  const eventRuns = new Map<string, { state: RecipeRunDisplay; revision: number }>()
  let runningSnapshot: ServerConnectionSnapshot['runs'] = null
  let runEventRevision = 0
  let selected: string | null = null
  let apiConnected = false
  let attempted = false
  let runGeneration = 0
  let runHubGeneration = 0
  let snapshot = initialConnection
  let handGuidePending = false
  let observeRobotControl: (() => void) | undefined
  let command: RecipeCommand | null = null
  let speedRevision = 0
  let parameterRevision = 0
  let parameterRunEpoch = 0
  const pendingParameterReads = new Map<string, number>()
  let parameterWrite: Promise<PromiseSettledResult<void>[]> | null = null
  const fieldSignals = createFieldSignalMonitor(api, mapping, (signals) => report({ fieldSignals: signals }), checkHttpFailure)
  const phases = createRecipePhaseMonitor((id) => api.recipePhases(id), canSyncRuns, (names) => report({ phases: names }))
  const access = createClientAccess(hubs.clientAccess, hubs.clientId, () => api.leaveClientAccess(hubs.clientId), (state, position) => {
    if (apiConnected) report({ access: state, accessPosition: position })
  })
  const robotState = createRobotStateMonitor(hubs.robotState, () => api.proxyStatus(), (proxy) => {
    if (!apiConnected) return
    report({ proxy })
    fieldSignals.setProxy(proxy)
    if (proxy === 'connected' && !command && !snapshot.speedChangePending) void refreshSpeed()
    else if (proxy !== 'connected') {
      speedRevision++
      report({ appliedSpeed: null })
    }
  }, (robotControl) => report({ robotControl }))
  const magnetOutputMonitor = createMagnetOutputMonitor(hubs.systemParameter, (outputs, online) => {
    report({ magnetOutputs: outputs, magnetStreamOnline: online })
  })

  function report(update: Partial<ServerConnectionSnapshot>) {
    if (abort.signal.aborted) return
    snapshot = { ...snapshot, ...update }
    publish(snapshot)
    observeRobotControl?.()
  }

  function confirmRobotControl(isConfirmed: () => boolean, timeoutMessage: string) {
    return new Promise<void>((resolve, reject) => {
      const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(3000)])
      function finish(error?: Error) {
        signal.removeEventListener('abort', onTimeout)
        observeRobotControl = undefined
        if (error) reject(error)
        else resolve()
      }
      function onTimeout() {
        finish(new Error(timeoutMessage))
      }
      observeRobotControl = () => {
        if (signal.aborted) return onTimeout()
        if (snapshot.state !== 'connected' || snapshot.proxy !== 'connected') {
          return finish(new Error(messages.proxyDisconnected))
        }
        if (isConfirmed()) finish()
      }
      signal.addEventListener('abort', onTimeout, { once: true })
      observeRobotControl()
    })
  }

  async function refreshSpeed() {
    const request = ++speedRevision
    const value = await api.globalSpeed().catch(() => null)
    if (request !== speedRevision || snapshot.proxy !== 'connected') return null
    report({ appliedSpeed: value })
    return value
  }

  hub.on('BlockStarted', (event: { recipeId?: string; phaseId?: string; isBackgroundPhase?: boolean }) => {
    const id = event?.recipeId
    const phaseId = event?.phaseId
    if (!id || !phaseId || event.isBackgroundPhase !== false || !canSyncRuns() ||
      (!subscriptions.has(id) && selected !== id)) return
    const run = eventRuns.get(id)
    if (run && !isActiveRun(run.state)) return
    phases.observe(id, phaseId)
  })

  function resetParameterUpdates() {
    parameterRunEpoch++
    pendingParameterReads.clear()
    if (snapshot.runtimeParameterUpdates.size > 0) report({ runtimeParameterUpdates: new Map() })
  }

  function updateRuntimeParameter(id: string, update: RuntimeParameterUpdate) {
    const updates = new Map(snapshot.runtimeParameterUpdates)
    updates.set(id, update)
    report({ runtimeParameterUpdates: updates })
  }

  hub.on('DynamicParameterChanged', (event: {
    source?: { recipeId?: string }
    parameterId?: string
    value?: unknown
    trayOffset?: RuntimeParameterUpdate['trayOffset']
  }) => {
    const recipeId = event?.source?.recipeId
    const id = event?.parameterId
    if (!recipeId || recipeId !== selected || typeof id !== 'string' || !id ||
      !canSyncRuns() || !isActiveRun(snapshot.runs?.get(recipeId)) || !Object.hasOwn(event, 'value')) return

    const revision = ++parameterRevision
    const { value, trayOffset } = event
    if (typeof value !== 'number' || !Number.isInteger(value) || Number.isSafeInteger(value)) {
      pendingParameterReads.delete(id)
      updateRuntimeParameter(id, { value, trayOffset, revision })
      return
    }

    // SignalR는 큰 정수를 JS 숫자로 전달하므로 정확한 값은 HTTP로 읽는다.
    const epoch = parameterRunEpoch
    pendingParameterReads.set(id, revision)
    void api.runtimeParameters(recipeId).then((parameters) => {
      if (epoch !== parameterRunEpoch || pendingParameterReads.get(id) !== revision) return
      const parameter = parameters.find((entry) => entry.id === id)
      if (parameter) updateRuntimeParameter(id, { value: parameter.value, trayOffset: parameter.trayOffset, revision })
    }).catch(checkHttpFailure).finally(() => {
      if (pendingParameterReads.get(id) === revision) pendingParameterReads.delete(id)
    })
  })

  function reportRuns() {
    if (!eventsOnline || !runningSnapshot) return
    const runs = new Map(runningSnapshot)
    for (const [id, { state }] of eventRuns) runs.set(id, state)
    const active = getActiveRuns(runs)
    fieldSignals.setRun(active.length === 0 ? null : active.length === 1 ? active[0][0] : undefined)
    if (selected && !isActiveRun(runs.get(selected))) resetParameterUpdates()
    report({ runs })
  }

  for (const [name, toState] of Object.entries(runEvents)) {
    hub.on(name, (event: RunEvent) => {
      const id = event?.recipe?.recipeId
      if (!id || !apiConnected || abort.signal.aborted) return
      const state = toState(event)
      eventRuns.set(id, { state, revision: ++runEventRevision })
      if (!isActiveRun(state)) {
        phases.remove(id)
        if (snapshot.restoreSpeed?.recipeId === id) report({ restoreSpeed: null })
      }
      reportRuns()
    })
  }

  let eventsOnline = false
  let eventStreamGeneration = 0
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
    runGeneration++
    resetParameterUpdates()
    eventRuns.clear()
    runningSnapshot = null
    fieldSignals.setRun(undefined)
    report({ runs: null, restoreSpeed: null, phases: phases.reset() })
  }

  function hubLost() {
    runHubGeneration++
    subscriptions.clear()
    clearRunState()
    report({ subscribedRecipes: new Set() })
  }

  hub.onreconnecting(() => {
    if (abort.signal.aborted) return
    hubLost()
    report({ hubState: 'reconnecting', hubMessage: messages.hubReconnecting })
  })
  hub.onreconnected(() => {
    if (!apiConnected || abort.signal.aborted) return
    report({ hubState: 'connected', hubMessage: messages.hubConnected })
    void syncRuns()
  })
  hub.onclose((error) => {
    if (abort.signal.aborted || !apiConnected) return
    hubLost()
    report({ hubState: 'disconnected', hubMessage: error ? connectionError(error) : messages.hubClosed })
    scheduleRecovery()
  })

  async function startRunHub() {
    if (!apiConnected || abort.signal.aborted || hub.state !== 'Disconnected') return
    report({ hubState: 'connecting', hubMessage: messages.hubConnecting })
    try {
      await hub.start()
      if (!apiConnected || abort.signal.aborted) return
      report({ hubState: 'connected', hubMessage: messages.hubConnected })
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
        eventStreamGeneration++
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
        // 같은 레시피를 다시 실행하면 이전 실행과 레시피 ID가 같다.
        const prior = recipeId ? eventRuns.get(recipeId) : undefined
        if (recipeId && prior && !isActiveRun(prior.state)) eventRuns.delete(recipeId)
        runGeneration++
        resetParameterUpdates()
        runningSnapshot = null
        fieldSignals.setRun(undefined)
        // 서버의 실행 목록을 다시 읽을 때까지 시작 버튼을 잠근다.
        report({ runs: null })
        void syncRuns()
      },
    })
  }

  async function readMode() {
    if (!eventsOnline || abort.signal.aborted) return
    const epoch = eventStreamGeneration
    const atRequest = modeRevision
    const isCurrent = () => eventsOnline && !abort.signal.aborted && epoch === eventStreamGeneration && atRequest === modeRevision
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
    const epoch = runGeneration
    const subscriptionGeneration = runHubGeneration
    const isCurrent = () => canSyncRuns() && epoch === runGeneration
    const atRequest = runEventRevision
    let running: Awaited<ReturnType<PanelApi['running']>>
    try {
      running = await api.running()
    } catch (error) {
      if (!isCurrent()) return
      clearRunState()
      reportSyncError('run', connectionError(error))
      checkHttpFailure(error)
      scheduleRecovery()
      return
    }
    if (!isCurrent()) return
    const active = new Map<string, RecipeRunDisplay>(running.map(({ recipeId, state }) => [recipeId, state]))
    for (const [id, event] of eventRuns) {
      if (event.revision <= atRequest && isActiveRun(event.state)) eventRuns.delete(id)
    }
    runningSnapshot = active
    phases.retain((id) => active.has(id) || eventRuns.has(id))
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
        // SSE가 닫혀도 Run Hub 연결이 유지될 수 있으므로 실제 구독 목록을 기록한다.
        if (hub.state === 'Connected' && subscriptionGeneration === runHubGeneration) subscriptions.add(id)
        if (!isCurrent()) return
        runSyncQueued = true
      }
      for (const id of subscriptions) {
        if (!isCurrent()) return
        if (desired.has(id)) continue
        await withTimeout(hub.invoke('UnsubscribeRecipe', id), 5000)
        if (hub.state === 'Connected' && subscriptionGeneration === runHubGeneration) subscriptions.delete(id)
      }
      if (isCurrent()) report({ subscribedRecipes: new Set(subscriptions) })
    } catch {
      if (isCurrent()) {
        try {
          await hub.stop()
        } catch (error) {
          if (!apiConnected || abort.signal.aborted) return
          hubLost()
          report({ hubState: 'disconnected', hubMessage: connectionError(error) })
          scheduleRecovery()
        }
      }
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
      message: attempted ? messages.apiReconnecting : messages.checkingApi,
    })
    try {
      const version = await api.version()
      if (abort.signal.aborted) return
      const wasOnline = apiConnected
      apiConnected = true
      attempted = true
      report({ state: 'connected', message: messages.apiConnected(formatServerVersion(version)) })
      if (wasOnline) return
      fieldSignals.start()
      access.start()
      robotState.start()
      magnetOutputMonitor.start()
      watchRecipeEvents()
      void startRunHub()
      void refreshRecipes()
    } catch (error) {
      if (abort.signal.aborted) return
      attempted = true
      apiConnected = false
      fieldSignals.stop()
      speedRevision++
      connectionGeneration++
      catalogSync = undefined
      eventsOnline = false
      eventStreamGeneration++
      releaseEvents?.()
      releaseEvents = undefined
      hubLost()
      modeError = runError = null
      report({
        ...initialConnection, command, handGuidePending, modeChangePending: snapshot.modeChangePending,
        controlManagerPending: snapshot.controlManagerPending, runStartError: snapshot.runStartError,
        magnetPending: snapshot.magnetPending, speedChangePending: snapshot.speedChangePending,
        message: messages.checkAddressAfterError(connectionError(error)),
      })
      await Promise.allSettled([hub.stop(), access.stop(), robotState.stop(), magnetOutputMonitor.stop()])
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
      resetParameterUpdates()
      void syncRuns()
    },
    refreshRecipes,
    async changeControlMode(mode) {
      if (abort.signal.aborted || controlModeBlock(snapshot) || mode === snapshot.mode) return
      const connectionEpoch = connectionGeneration
      const streamEpoch = eventStreamGeneration
      const previousRevision = modeRevision
      report({ modeChangePending: true, modeChangeError: null })
      let failure: string | null = null
      try {
        const confirmed = await api.setControlMode(mode, access.clientId)
        if (connectionEpoch !== connectionGeneration || abort.signal.aborted) return
        if (eventsOnline && streamEpoch === eventStreamGeneration && previousRevision === modeRevision) {
          modeRevision++
          report({ mode: confirmed })
          reportSyncError('mode', null)
        } else {
          await readMode()
        }
      } catch (error) {
        failure = error instanceof HttpResponseError && error.status === 409
          ? messages.manualControlsRequireIdle : messages.modeChangeFailed
        checkHttpFailure(error)
        await Promise.all([readMode(), syncRuns()])
      } finally {
        report({
          modeChangePending: false,
          modeChangeError: connectionEpoch === connectionGeneration ? failure : null,
        })
      }
    },
    async setControlManagerEnabled(enabled) {
      if (abort.signal.aborted || snapshot.controlManagerPending) return
      const unavailable = controlManagerUnavailableReason(snapshot)
      if (unavailable) {
        report({ controlManagerError: unavailable })
        return
      }
      if (snapshot.robotControl.controlManagerEnabled === enabled) return

      const epoch = connectionGeneration
      report({ controlManagerPending: true, controlManagerError: null })
      let failure: string | null = null
      try {
        await api.setControlManagerEnabled(enabled, access.clientId)
        if (abort.signal.aborted || epoch !== connectionGeneration) return
        await confirmRobotControl(() => snapshot.robotControl.connection === 'connected' &&
          snapshot.robotControl.controlManagerEnabled === enabled, messages.controlManagerConfirmationTimeout)
        if (enabled) void refreshSpeed()
      } catch (error) {
        if (abort.signal.aborted || epoch !== connectionGeneration) return
        failure = connectionError(error)
        checkHttpFailure(error)
        if (error instanceof HttpResponseError && error.status === 409) void syncRuns()
      } finally {
        report({ controlManagerPending: false, controlManagerError: epoch === connectionGeneration ? failure : null })
      }
    },
    async toggleHandGuide() {
      if (handGuidePending || abort.signal.aborted || handGuideUnavailableReason(snapshot)) return
      const { left, right } = snapshot.robotControl
      // 양쪽이 모두 꺼진 상태에서만 켠다. 좌우 상태가 다르면 양쪽을 끈다.
      const target = left === false && right === false
      handGuidePending = true
      report({ handGuidePending, handGuideError: null })
      let failure: string | null = null
      try {
        const results = await Promise.allSettled([
          api.setHandGuide('left', target, access.clientId),
          api.setHandGuide('right', target, access.clientId),
        ])
        for (const result of results) {
          if (result.status === 'rejected') {
            checkHttpFailure(result.reason)
            failure ??= connectionError(result.reason)
          }
        }
        if (!failure) {
          await confirmRobotControl(() => snapshot.robotControl.left === target && snapshot.robotControl.right === target,
            messages.handGuideConfirmationTimeout)
        }
      } catch (error) {
        failure = connectionError(error)
      } finally {
        handGuidePending = false
        report({ handGuidePending, handGuideError: failure })
      }
    },
    async setMagnet(arm, enabled) {
      if (abort.signal.aborted || snapshot.magnetPending.has(arm) || magnetUnavailableReason(snapshot)) return
      if (snapshot.magnetOutputs[arm] === enabled) return
      const epoch = connectionGeneration
      report({ magnetPending: new Set([...snapshot.magnetPending, arm]) })
      try {
        await api.setMagnet(arm, enabled, access.clientId)
      } catch (error) {
        if (abort.signal.aborted || epoch !== connectionGeneration) return
        checkHttpFailure(error)
        if (error instanceof HttpResponseError && error.status === 409) await Promise.all([readMode(), syncRuns()])
      } finally {
        const pending = new Set(snapshot.magnetPending)
        pending.delete(arm)
        report({ magnetPending: pending })
      }
    },
    async applySpeed(recipeId, speed) {
      if (command || abort.signal.aborted || selected !== recipeId || !canCommand(snapshot, recipeId, 'run')) {
        throw new Error(messages.commandContextChanged)
      }
      if (!isValidRunSpeed(speed)) throw new Error(messages.invalidRunSpeed)

      const epoch = connectionGeneration
      speedRevision++
      report({ speedChangePending: true })
      try {
        await api.setGlobalSpeed(speed, access.clientId)
        const confirmedSpeed = await refreshSpeed()
        if (abort.signal.aborted || epoch !== connectionGeneration || snapshot.proxy !== 'connected' ||
          confirmedSpeed === null || Math.abs(confirmedSpeed - speed) > 0.0001) {
          throw new Error(messages.speedConfirmationFailed)
        }
      } catch (error) {
        checkHttpFailure(error)
        if (error instanceof HttpResponseError && error.status === 409) void Promise.all([readMode(), syncRuns()])
        throw new Error(connectionError(error), { cause: error })
      } finally {
        report({ speedChangePending: false })
      }
    },
    async executeCommand(action, recipeId, resumeSpeed) {
      if (command || (action === 'run' && parameterWrite) || abort.signal.aborted || selected !== recipeId || !canCommand(snapshot, recipeId, action)) return
      command = action
      report({ command, commandError: null, runStartError: null })
      const stillAllowed = () => !abort.signal.aborted && selected === recipeId &&
        canCommand(snapshot, recipeId, action)
      try {
        const confirmedSpeed = snapshot.restoreSpeed?.recipeId === recipeId ? snapshot.restoreSpeed.value : undefined
        const speed = action === 'run' ? await refreshSpeed()
          : action === 'resume' ? resumeSpeed ?? confirmedSpeed ?? snapshot.appliedSpeed : undefined
        const beforePause = action === 'pause' ? await api.globalSpeed().catch(() => undefined) : undefined
        if (!stillAllowed()) throw new Error(messages.commandContextChanged)
        if ((action === 'run' || action === 'resume') && !isValidRunSpeed(speed)) {
          throw new Error(action === 'run' && speed === null ? messages.speedReadFailed : messages.invalidRunSpeed)
        }
        await api.command(action, recipeId, access.clientId,
          action === 'resume' ? speed ?? undefined : action === 'stop' ? confirmedSpeed ?? 0 : undefined)
        if (action === 'pause') {
          report({ restoreSpeed: beforePause !== undefined && beforePause > 0 ? { recipeId, value: beforePause } : null })
        } else {
          report({ restoreSpeed: null })
        }
      } catch (error) {
        const message = connectionError(error)
        report(action === 'run' ? { runStartError: message } : { commandError: message })
        checkHttpFailure(error)
        if (error instanceof HttpResponseError && error.status === 409) void readMode()
        if (error instanceof HttpResponseError && error.status === 404) void refreshRecipes()
      } finally {
        try {
          await Promise.all([syncRuns(), snapshot.proxy === 'connected' ? refreshSpeed() : undefined])
        } finally {
          command = null
          report({ command: null })
        }
      }
    },
    dismissRunStartError() {
      report({ runStartError: null })
    },
    readProductionSummary: api.readProductionSummary,
    readDailyStatistics: api.readDailyStatistics,
    readRecentWork: api.readRecentWork,
    async readParameters(recipeId, scope, signal) {
      await parameterWrite
      if (abort.signal.aborted || !apiConnected) throw new Error(messages.apiRequired)
      try {
        if (!snapshot.runs || isActiveRun(snapshot.runs.get(recipeId)) !== (scope === 'runtime')) {
          throw new Error(messages.parameterRunStateChanged)
        }
        const revision = parameterRevision
        const parameters = scope === 'runtime'
          ? await api.runtimeParameters(recipeId, signal)
          : await api.recipeParameters(recipeId, signal)
        return { parameters, revision }
      } catch (error) {
        checkHttpFailure(error)
        throw error
      }
    },
    async saveParameters(recipeId, scope, changes) {
      if (abort.signal.aborted || !apiConnected || snapshot.access !== 'active' || selected !== recipeId) {
        throw new Error(messages.checkApiAndAccess)
      }
      if (parameterWrite) throw new Error(messages.parameterWriteInProgress)
      if (!snapshot.runs || command || isActiveRun(snapshot.runs.get(recipeId)) !== (scope === 'runtime')) {
        throw new Error(messages.parameterRunStateChanged)
      }
      if (scope === 'idle') {
        const save = api.saveRecipeParameters(recipeId, changes, access.clientId)
        parameterWrite = Promise.allSettled(changes.map(() => save))
      } else {
        parameterWrite = Promise.allSettled(changes.map((change) => api.saveParameter(recipeId, change, access.clientId)))
      }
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
      fieldSignals.stop()
      releaseEvents?.()
      for (const name of Object.keys(runEvents)) hub.off(name)
      hub.off('BlockStarted')
      hub.off('DynamicParameterChanged')
      if (hub.state === 'Connected') {
        await withTimeout(Promise.allSettled(
          [...subscriptions].map((id) => hub.send('UnsubscribeRecipe', id)),
        ), 500).catch(() => undefined)
      }
      subscriptions.clear()
      await Promise.all([hub.stop(), access.stop(true), robotState.stop(), magnetOutputMonitor.stop()])
    },
  }
}
