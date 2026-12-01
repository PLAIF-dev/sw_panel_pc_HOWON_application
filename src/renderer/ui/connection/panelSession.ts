import { messages } from '../../../shared/ko-KR'
import { fieldMapping, parameterSignal, recipeMapping } from './fieldSignals'
import { connectionError, formatServerVersion, HttpResponseError, type ControlMode, type PanelApi, type ParameterChange, type RecipeCommand } from './panelApi'
import type { PanelHubs } from './panelTransport'
import { createClientAccess } from './clientAccess'
import { canCommand, controlModeBlock, isActiveRun } from './recipeCommands'
import { createRobotStateMonitor } from './robotStateMonitor'
import { withTimeout } from './withTimeout'
import { inactiveRecipeSignals, initialConnection, type RecipeRunDisplay, type ServerConnectionSnapshot } from '../serverConnectionStore'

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
  executeCommand: (action: RecipeCommand, recipeId: string, speed?: number) => Promise<void>
  readParameters: (recipeId: string, signal?: AbortSignal) => ReturnType<PanelApi['runtimeParameters']>
  saveParameters: (recipeId: string, changes: ParameterChange[]) => Promise<PromiseSettledResult<void>[]>
  close: () => Promise<void>
}

type PanelSessionDependencies = {
  api: PanelApi
  hubs: PanelHubs
  abort: AbortController
  mapping?: typeof fieldMapping
}

export function createPanelSession(
  { api, hubs, abort, mapping = fieldMapping }: PanelSessionDependencies,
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
  let speedRevision = 0
  const hasFieldMapping = !!mapping.operation || Object.keys(mapping.recipes).length > 0
  let fieldTimer: ReturnType<typeof setTimeout> | undefined
  let fieldRun: string | null | undefined
  let fieldRevision = 0
  const phaseRequests = new Map<string, { phaseId: string; names: ReturnType<PanelApi['recipePhases']> }>()
  let parameterWrite: Promise<PromiseSettledResult<void>[]> | null = null
  const access = createClientAccess(hubs.clientAccess, hubs.clientId, () => api.leaveClientAccess(hubs.clientId), (state, position) => {
    if (apiConnected) report({ access: state, accessPosition: position })
  })
  const robotState = createRobotStateMonitor(hubs.robotState, () => api.proxyStatus(), (proxy) => {
    if (!apiConnected) return
    report({ proxy })
    if (proxy === 'connected' && !command) void refreshSpeed()
    else if (proxy !== 'connected') {
      speedRevision++
      report({
        appliedSpeed: null,
        fieldSignals: {
          ...snapshot.fieldSignals,
          robotAlarm: fieldRun === null ? 'runOnly' : 'unknown',
        },
      })
    }
  })

  function report(update: Partial<ServerConnectionSnapshot>) {
    if (abort.signal.aborted) return
    snapshot = { ...snapshot, ...update }
    publish(update)
  }

  async function refreshSpeed() {
    const request = ++speedRevision
    const value = await api.globalSpeed().catch(() => null)
    if (request === speedRevision && snapshot.proxy === 'connected') report({ appliedSpeed: value })
    return value
  }

  function setFieldRun(run: typeof fieldRun) {
    if (run === fieldRun) return
    fieldRun = run
    fieldRevision++
    report({ fieldSignals: {
      ...snapshot.fieldSignals,
      ...(run === null ? inactiveRecipeSignals : {
        carriageConnection: 'unknown', robotAlarm: 'unknown', carriageAlarm: 'unknown',
      } as const),
    } })
  }

  async function pollFieldSignals() {
    if (!hasFieldMapping || !apiConnected || abort.signal.aborted) return
    const request = fieldRevision
    const epoch = connectionGeneration
    const config = fieldRun ? recipeMapping(mapping, fieldRun) : undefined
    const operation = mapping.operation
    const [rawOperation, parameters] = await Promise.all([
      operation ? api.slaveRegister(operation).catch((error) => {
        if (epoch === connectionGeneration) checkHttpFailure(error)
        return undefined
      }) : undefined,
      fieldRun && (config?.carriageConnection || config?.robotAlarm || config?.carriageAlarm)
        ? api.runtimeParameters(fieldRun).catch((error) => {
          if (epoch === connectionGeneration) checkHttpFailure(error)
          return []
        }) : [],
    ])
    if (!apiConnected || abort.signal.aborted || epoch !== connectionGeneration) return
    const current = snapshot.fieldSignals
    const carriageConnection = parameterSignal(config?.carriageConnection, parameters)
    const next = {
      ...current,
      operation: operation?.values.find(([raw]) => raw === rawOperation)?.[1] ?? 'unknown',
      ...(request === fieldRevision && fieldRun ? {
        carriageConnection,
        robotAlarm: snapshot.proxy === 'connected' ? parameterSignal(config?.robotAlarm, parameters) : 'unknown',
        carriageAlarm: carriageConnection === 'connected' ? parameterSignal(config?.carriageAlarm, parameters) : 'unknown',
      } : {}),
    } satisfies typeof current
    if (current.operation !== next.operation || current.carriageConnection !== next.carriageConnection ||
      current.robotAlarm !== next.robotAlarm || current.carriageAlarm !== next.carriageAlarm) {
      report({ fieldSignals: next })
    }
    fieldTimer = setTimeout(() => { void pollFieldSignals() }, 1000)
  }

  function clearPhase(id: string) {
    phaseRequests.delete(id)
    if (!snapshot.phases.has(id)) return
    const phases = new Map(snapshot.phases)
    phases.delete(id)
    report({ phases })
  }

  hub.on('BlockStarted', (event: { recipeId?: string; phaseId?: string; isBackgroundPhase?: boolean }) => {
    const id = event?.recipeId
    const phaseId = event?.phaseId
    if (!id || !phaseId || event.isBackgroundPhase !== false || !canSyncRuns() ||
      (!subscriptions.has(id) && selected !== id) || terminal.has(eventRuns.get(id)?.state ?? 'running')) return

    const previous = phaseRequests.get(id)
    if (previous?.phaseId === phaseId) return
    const current = { phaseId, names: previous?.names ?? api.recipePhases(id) }
    phaseRequests.set(id, current)
    if (snapshot.phases.has(id)) {
      const phases = new Map(snapshot.phases)
      phases.delete(id)
      report({ phases })
    }
    void current.names.then((names) => {
      if (phaseRequests.get(id) !== current || !canSyncRuns()) return
      const name = names.get(phaseId)
      if (!name) {
        phaseRequests.delete(id)
        return
      }
      report({ phases: new Map(snapshot.phases).set(id, name) })
    }).catch(() => {
      if (phaseRequests.get(id) === current) phaseRequests.delete(id)
    })
  })

  function reportRuns() {
    if (!eventsOnline || !runningSnapshot) return
    const runs = new Map(runningSnapshot)
    for (const [id, { state }] of eventRuns) runs.set(id, state)
    const active = [...runs].filter(([, state]) => isActiveRun(state))
    setFieldRun(active.length === 0 ? null : active.length === 1 ? active[0][0] : undefined)
    report({ runs })
  }

  for (const [name, toState] of Object.entries(runEvents)) {
    hub.on(name, (event: RunEvent) => {
      const id = event?.recipe?.recipeId
      if (!id || !apiConnected || abort.signal.aborted) return
      const state = toState(event)
      eventRuns.set(id, { state, revision: ++revision })
      if (terminal.has(state)) {
        clearPhase(id)
        if (snapshot.restoreSpeed?.recipeId === id) report({ restoreSpeed: null })
      }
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
    setFieldRun(undefined)
    phaseRequests.clear()
    report({ runs: null, restoreSpeed: null, phases: new Map() })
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
        setFieldRun(undefined)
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
      clearRunState()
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
    for (const id of phaseRequests.keys()) {
      if (!active.has(id) && !eventRuns.has(id)) clearPhase(id)
    }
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
      void pollFieldSignals()
      access.start()
      robotState.start()
      watchRecipeEvents()
      void startRunHub()
      void refreshRecipes()
    } catch (error) {
      if (abort.signal.aborted) return
      attempted = true
      apiConnected = false
      clearTimeout(fieldTimer)
      speedRevision++
      connectionGeneration++
      catalogSync = undefined
      eventsOnline = false
      eventsGeneration++
      releaseEvents?.()
      releaseEvents = undefined
      hubLost()
      modeError = runError = null
      report({
        ...initialConnection, command, modeChangePending: snapshot.modeChangePending,
        message: messages.checkAddressAfterError(connectionError(error)),
      })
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
    async changeControlMode(mode) {
      if (abort.signal.aborted || controlModeBlock(snapshot) || mode === snapshot.mode) return
      const connectionEpoch = connectionGeneration
      const streamEpoch = eventsGeneration
      const previousRevision = modeRevision
      report({ modeChangePending: true, modeChangeError: null })
      let failure: string | null = null
      try {
        const confirmed = await api.setControlMode(mode, access.clientId)
        if (connectionEpoch !== connectionGeneration || abort.signal.aborted) return
        if (eventsOnline && streamEpoch === eventsGeneration && previousRevision === modeRevision) {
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
    async executeCommand(action, recipeId, requestedSpeed) {
      if (command || abort.signal.aborted || selected !== recipeId || !canCommand(snapshot, recipeId, action)) return
      command = action
      report({ command, commandError: null })
      const stillAllowed = () => !abort.signal.aborted && selected === recipeId &&
        canCommand(snapshot, recipeId, action)
      try {
        const confirmedSpeed = snapshot.restoreSpeed?.recipeId === recipeId ? snapshot.restoreSpeed.value : undefined
        const speed = action === 'run' ? requestedSpeed ?? snapshot.appliedSpeed
          : action === 'resume' ? requestedSpeed ?? confirmedSpeed : undefined
        if ((action === 'run' || action === 'resume') &&
          (typeof speed !== 'number' || !Number.isFinite(speed) || speed < 0.01 || speed > 1)) {
          throw new Error(messages.invalidRunSpeed)
        }
        const beforePause = action === 'pause' ? await api.globalSpeed().catch(() => undefined) : undefined
        if (!stillAllowed()) throw new Error(messages.commandContextChanged)
        if (action === 'run' && typeof speed === 'number') {
          await api.setGlobalSpeed(speed, access.clientId)
          // Refresh authoritative run and mode state after the separate speed write.
          await Promise.all([readMode(), syncRuns()])
          if (!stillAllowed()) throw new Error(messages.commandContextChanged)
        }
        await api.command(action, recipeId, access.clientId,
          action === 'resume' ? speed ?? undefined : action === 'stop' ? confirmedSpeed ?? 0 : undefined)
        if (action === 'pause') {
          report({ restoreSpeed: beforePause !== undefined && beforePause > 0 ? { recipeId, value: beforePause } : null })
        } else {
          report({ restoreSpeed: null })
        }
      } catch (error) {
        report({ commandError: connectionError(error) })
        checkHttpFailure(error)
        if (error instanceof HttpResponseError && error.status === 409) void readMode()
        if (error instanceof HttpResponseError && error.status === 404) void refreshRecipes()
      } finally {
        await Promise.all([syncRuns(), snapshot.proxy === 'connected' ? refreshSpeed() : undefined])
        command = null
        report({ command: null })
      }
    },
    async readParameters(recipeId, signal) {
      await parameterWrite
      if (abort.signal.aborted || !apiConnected) throw new Error(messages.checkApi)
      try {
        return await api.runtimeParameters(recipeId, signal)
      } catch (error) {
        checkHttpFailure(error)
        throw error
      }
    },
    async saveParameters(recipeId, changes) {
      if (abort.signal.aborted || !apiConnected || snapshot.access !== 'active' || selected !== recipeId) {
        throw new Error(messages.checkApiAndAccess)
      }
      if (parameterWrite) throw new Error(messages.parameterWriteInProgress)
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
      clearTimeout(fieldTimer)
      releaseEvents?.()
      for (const name of Object.keys(runEvents)) hub.off(name)
      hub.off('BlockStarted')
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
