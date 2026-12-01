import { HttpResponseError, type Recipe, type RunningRecipe, type RuntimeParameter } from '../panelApi'
import type { PanelHub, PanelTransportFactory, RecipeEventHandlers } from '../panelTransport'

const clientId = 'mock-panel'
const recipe: Recipe = { recipeId: 'mock-recipe', name: '모의 레시피', type: 'recipe' }
const sampleParameters: RuntimeParameter[] = [
  { id: 'enabled', name: '사용 여부', kind: 'bool', value: true, writable: true },
  { id: 'count', name: '반복 횟수', kind: 'int', value: 3, writable: true },
  { id: 'ratio', name: '속도 비율', kind: 'float', value: 0.8, writable: true },
]

type MockHubHandlers = {
  start?: () => void
  stop?: () => void
  invoke?: (method: string, id?: string) => void
}

class MockHub implements PanelHub {
  state: PanelHub['state'] = 'Disconnected'
  private events = new Map<string, ((payload: unknown) => void)[]>()
  private closed: (() => void)[] = []

  constructor(private handlers: MockHubHandlers = {}) {}

  async start() {
    if (this.state !== 'Disconnected') return
    this.state = 'Connected'
    this.handlers.start?.()
  }

  async stop() {
    if (this.state === 'Disconnected') return
    this.state = 'Disconnected'
    this.handlers.stop?.()
    this.closed.forEach((handler) => handler())
  }

  async invoke(method: string, id?: string) {
    if (this.state !== 'Connected') throw new Error('모의 Hub가 연결되어 있지 않습니다.')
    this.handlers.invoke?.(method, id)
  }

  send(method: string, id?: string) {
    return this.invoke(method, id)
  }

  on<Payload>(event: string, handler: (payload: Payload) => void) {
    const callbacks = this.events.get(event) ?? []
    callbacks.push((payload) => handler(payload as Payload))
    this.events.set(event, callbacks)
  }

  off(event: string) {
    this.events.delete(event)
  }

  // The in-memory hub has no automatic reconnect cycle.
  onreconnecting() {}
  onreconnected() {}

  onclose(handler: () => void) {
    this.closed.push(handler)
  }

  emit(event: string, data: unknown) {
    if (this.state === 'Connected') this.events.get(event)?.forEach((handler) => handler(data))
  }
}

type RunListener = (recipeId: string, event: string) => void

function createMockServer() {
  return {
    run: null as RunningRecipe | null,
    globalSpeed: 0.8,
    parameters: sampleParameters.map((parameter) => ({ ...parameter })),
    runListeners: new Set<RunListener>(),
    recipeEventListeners: new Set<RecipeEventHandlers>(),
  }
}

export function createMockPanelTransport(): PanelTransportFactory {
  const servers = new Map<string, ReturnType<typeof createMockServer>>()

  function getServer(baseUrl: string) {
    let server = servers.get(baseUrl)
    if (!server) {
      server = createMockServer()
      servers.set(baseUrl, server)
    }
    return server
  }

  return {
    createApi(baseUrl, signal) {
      const server = getServer(baseUrl)

      function checkRunning(recipeId: string) {
        signal.throwIfAborted()
        if (server.run?.recipeId !== recipeId) throw new HttpResponseError(404, '모의 레시피가 실행 중이 아닙니다.')
        return server.run
      }

      function sendRunEvent(recipeId: string, event: string) {
        server.runListeners.forEach((listener) => listener(recipeId, event))
      }

      return {
        async version() {
          signal.throwIfAborted()
          return '모의 서버'
        },
        async recipes() {
          signal.throwIfAborted()
          return [{ ...recipe }]
        },
        async controlMode() {
          signal.throwIfAborted()
          return 'manual'
        },
        async running() {
          signal.throwIfAborted()
          return server.run ? [{ ...server.run }] : []
        },
        async globalSpeed() {
          signal.throwIfAborted()
          return server.globalSpeed
        },
        async command(action, id, _clientId, speed) {
          signal.throwIfAborted()
          if (action === 'run') {
            if (id !== recipe.recipeId) throw new HttpResponseError(404, '모의 레시피를 찾을 수 없습니다.')
            if (server.run) throw new HttpResponseError(409, '이미 실행 중입니다.')
            server.run = { recipeId: id, state: 'running' }
            server.parameters = sampleParameters.map((parameter) => ({ ...parameter }))
            server.recipeEventListeners.forEach((handler) => handler.onRunStarted(id))
            return
          }
          const running = checkRunning(id)
          switch (action) {
            case 'pause':
              server.globalSpeed = 0
              running.state = 'paused'
              sendRunEvent(id, 'RecipePaused')
              break
            case 'resume':
              server.globalSpeed = speed ?? server.globalSpeed
              running.state = 'running'
              sendRunEvent(id, 'RecipeResumed')
              break
            case 'stop':
              if (running.state === 'paused' && speed !== undefined) server.globalSpeed = speed
              server.run = null
              sendRunEvent(id, 'RecipeStopped')
              break
          }
        },
        async runtimeParameters(recipeId, readSignal) {
          readSignal?.throwIfAborted()
          checkRunning(recipeId)
          return server.parameters.map((parameter) => ({ ...parameter }))
        },
        async saveParameter(recipeId, change) {
          checkRunning(recipeId)
          const parameter = server.parameters.find(({ id }) => id === change.id)
          if (!parameter) throw new HttpResponseError(404, '모의 파라미터를 찾을 수 없습니다.')
          if (!parameter.writable) throw new HttpResponseError(409, '읽기 전용 파라미터입니다.')
          parameter.value = change.value
        },
        async proxyStatus() {
          signal.throwIfAborted()
          return 'connected'
        },
        async leaveClientAccess() {},
      }
    },
    createHubs(baseUrl) {
      const server = getServer(baseUrl)
      const subscriptions = new Set<string>()
      const listener: RunListener = (recipeId, event) => {
        if (subscriptions.has(recipeId)) run.emit(event, { recipe: { recipeId } })
      }
      const run = new MockHub({
        start: () => { server.runListeners.add(listener) },
        stop: () => { server.runListeners.delete(listener); subscriptions.clear() },
        invoke(method, recipeId) {
          if (!recipeId) return
          if (method === 'SubscribeRecipe') subscriptions.add(recipeId)
          if (method === 'UnsubscribeRecipe') subscriptions.delete(recipeId)
        },
      })
      const robotState = new MockHub({
        invoke(method) {
          if (method === 'Subscribe') robotState.emit('StreamStateResponse', {})
        },
      })
      const clientAccess = new MockHub({
        start: () => clientAccess.emit('AccessStatus', { clientId, state: 'active', position: null }),
      })
      return {
        run, robotState, clientAccess, clientId,
        recipeEvents: {
          subscribe(handlers) {
            server.recipeEventListeners.add(handlers)
            queueMicrotask(() => {
              if (server.recipeEventListeners.has(handlers)) handlers.onOpen()
            })
            return () => { server.recipeEventListeners.delete(handlers) }
          },
        },
      }
    },
  }
}
