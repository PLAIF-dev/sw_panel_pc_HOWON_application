import { HubConnectionBuilder, HubConnectionState } from '@microsoft/signalr'
import { connectionError, createPanelApi } from './panelApi'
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
  close: () => Promise<void>
}

function withTimeout<T>(request: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('실시간 연결 응답 시간 초과')), milliseconds)
    void request.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

export function createPanelSession(
  baseUrl: string,
  publish: (snapshot: Partial<ServerConnectionSnapshot>) => void,
): PanelSession {
  const abort = new AbortController()
  const api = createPanelApi(baseUrl, abort.signal)
  const hub = new HubConnectionBuilder()
    .withUrl(`${baseUrl}/hubs/run`, { timeout: 5000 })
    .withAutomaticReconnect({ nextRetryDelayInMilliseconds: ({ elapsedMilliseconds }) =>
      elapsedMilliseconds < 60_000 ? 2000 : 10_000 })
    .build()
  const subscriptions = new Set<string>()
  const eventRuns = new Map<string, { state: RecipeRunDisplay; revision: number }>()
  const terminal = new Set<RecipeRunDisplay>(['completed', 'stopped', 'failed'])
  let runningSnapshot: ServerConnectionSnapshot['runs'] = null
  let revision = 0
  let selected: string | null = null
  let apiConnected = false
  let attempted = false
  let connectedBefore = false
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let started = false
  let refreshing = false
  let refreshQueued = false

  function report(snapshot: Partial<ServerConnectionSnapshot>) {
    if (!abort.signal.aborted) publish(snapshot)
  }

  function reportRuns() {
    if (!runningSnapshot) return
    const runs = new Map(runningSnapshot)
    for (const [id, { state }] of eventRuns) runs.set(id, state)
    report({ runs })
  }

  for (const [name, toState] of Object.entries(runEvents)) {
    hub.on(name, (event: RunEvent) => {
      const id = event?.recipe?.recipeId
      if (!id || !apiConnected || abort.signal.aborted) return
      eventRuns.set(id, { state: toState(event), revision: ++revision })
      reportRuns()
    })
  }

  function hubLost() {
    generation++
    subscriptions.clear()
    eventRuns.clear()
    runningSnapshot = null
    report({ runs: null })
  }

  hub.onreconnecting(() => {
    if (abort.signal.aborted) return
    hubLost()
    report({ hubState: 'reconnecting', hubMessage: '실시간 연결 복구 중' })
  })
  hub.onreconnected(() => requestRefresh())
  hub.onclose((error) => {
    if (abort.signal.aborted || !apiConnected) return
    hubLost()
    report({ hubState: 'disconnected', hubMessage: error ? connectionError(error) : '실시간 연결 종료' })
  })

  async function refreshHub(recipeIds: Set<string>, snapshotGeneration: number) {
    if (abort.signal.aborted || hub.state === HubConnectionState.Reconnecting) return
    let subscriptionsChanged = false
    if (hub.state === HubConnectionState.Disconnected) {
      report({ hubState: connectedBefore ? 'reconnecting' : 'connecting', hubMessage: 'Run Hub 연결 중' })
      await hub.start()
      if (abort.signal.aborted) return
      connectedBefore = true
      subscriptionsChanged = true
    }
    try {
      for (const id of recipeIds) {
        if (abort.signal.aborted || snapshotGeneration !== generation) return
        if (subscriptions.has(id)) continue
        await withTimeout(hub.invoke('SubscribeRecipe', id), 5000)
        if (abort.signal.aborted || snapshotGeneration !== generation) return
        subscriptions.add(id)
        subscriptionsChanged = true
      }
      for (const id of subscriptions) {
        if (abort.signal.aborted || snapshotGeneration !== generation) return
        if (recipeIds.has(id)) continue
        await withTimeout(hub.invoke('UnsubscribeRecipe', id), 5000)
        if (abort.signal.aborted || snapshotGeneration !== generation) return
        subscriptions.delete(id)
        eventRuns.delete(id)
      }
      report({ hubState: 'connected', hubMessage: 'Run Hub 연결됨' })
      if (subscriptionsChanged) refreshQueued = true
    } catch (error) {
      if (snapshotGeneration === generation) await hub.stop()
      throw error
    }
  }

  async function refresh() {
    if (!apiConnected) report({
      state: attempted ? 'reconnecting' : 'connecting',
      message: attempted ? '저장된 주소로 재연결 중' : 'API 서버 확인 중',
    })
    let version: string
    try {
      version = await api.version()
    } catch (error) {
      if (abort.signal.aborted) return
      attempted = true
      apiConnected = false
      hubLost()
      report({ ...initialConnection, message: `${connectionError(error)} · 설정에서 주소를 확인하세요` })
      await hub.stop()
      return
    }
    if (abort.signal.aborted) return
    attempted = true
    apiConnected = true
    report({ state: 'connected', message: `API 서버 연결됨 · ${version}` })

    const eventRevision = revision
    const snapshotGeneration = generation
    const [mode, recipes, running, proxy] = await Promise.allSettled([
      api.controlMode(), api.recipes(), api.running(), api.proxyConnected(),
    ])
    if (abort.signal.aborted) return
    report({
      mode: mode.status === 'fulfilled' ? mode.value : null,
      proxy: proxy.status === 'fulfilled' ? (proxy.value ? 'connected' : 'disconnected') : 'unknown',
      recipes: recipes.status === 'fulfilled' ? recipes.value : null,
      recipesError: recipes.status === 'rejected' ? connectionError(recipes.reason) : null,
      runtimeError: mode.status === 'rejected' ? connectionError(mode.reason)
        : running.status === 'rejected' ? connectionError(running.reason) : null,
    })

    const activeRuns = new Map<string, RecipeRunDisplay>(
      running.status === 'fulfilled' ? running.value.map(({ recipeId, state }) => [recipeId, state]) : [],
    )
    if (snapshotGeneration === generation) {
      runningSnapshot = running.status === 'fulfilled' ? activeRuns : null
      for (const [id, event] of eventRuns) {
        if (event.revision > eventRevision) continue
        if (!terminal.has(event.state) || activeRuns.has(id)) eventRuns.delete(id)
      }
      if (runningSnapshot) reportRuns()
      else report({ runs: null })
    }

    const desired = new Set(activeRuns.keys())
    if (selected) desired.add(selected)
    try {
      await refreshHub(desired, snapshotGeneration)
    } catch (error) {
      if (hub.state !== HubConnectionState.Reconnecting) {
        report({ hubState: 'disconnected', hubMessage: connectionError(error) })
      }
    }
  }

  function requestRefresh() {
    if (abort.signal.aborted) return
    clearTimeout(timer)
    if (refreshing) {
      refreshQueued = true
      return
    }
    refreshing = true
    void refresh().catch((error: unknown) => {
      report({ ...initialConnection, message: connectionError(error) })
    }).finally(() => {
      refreshing = false
      if (abort.signal.aborted) return
      if (refreshQueued) {
        refreshQueued = false
        requestRefresh()
      } else {
        timer = setTimeout(requestRefresh, 3000)
      }
    })
  }

  return {
    start() {
      started = true
      requestRefresh()
    },
    selectRecipe(recipeId) {
      if (selected === recipeId || abort.signal.aborted) return
      selected = recipeId
      if (started) requestRefresh()
    },
    async close() {
      abort.abort()
      clearTimeout(timer)
      for (const name of Object.keys(runEvents)) hub.off(name)
      if (hub.state === HubConnectionState.Connected) {
        await withTimeout(Promise.allSettled(
          [...subscriptions].map((id) => hub.send('UnsubscribeRecipe', id)),
        ), 500).catch(() => undefined)
      }
      subscriptions.clear()
      await hub.stop()
    },
  }
}
