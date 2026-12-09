import { createMockStatistics } from './mockStatistics'
import { messages } from '../../../../shared/ko-KR'
import { mockFieldMapping } from '../fieldSignals'
import { magnetOutputKeys } from '../magnetFeedback'
import { HttpResponseError, type ControlMode, type Recipe, type RunningRecipe, type RuntimeParameter } from '../panelApi'
import type { PanelHub, PanelTransportFactory, RecipeEventHandlers } from '../panelTransport'

const clientId = 'mock-panel'
const recipes: Recipe[] = [
  { recipeId: 'mock-recipe', name: messages.mockRecipe, type: 'recipe' },
  { recipeId: 'mock-secondary-recipe', name: messages.mockSecondaryRecipe, type: 'recipe' },
]
const sampleParameters: RuntimeParameter[] = [
  { id: 'enabled', name: messages.mockEnabled, kind: 'bool', value: true, writable: true },
  { id: 'count', name: messages.mockCount, kind: 'int', value: 3, writable: true },
  { id: 'ratio', name: messages.mockRatio, kind: 'float', value: 0.8, writable: true },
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
    if (this.state !== 'Connected') throw new Error(messages.mockHubOffline)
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

  // 메모리에서 동작하는 모의 허브는 자동 재연결을 수행하지 않는다.
  onreconnecting() {}
  onreconnected() {}

  onclose(handler: () => void) {
    this.closed.push(handler)
  }

  emit(event: string, data: unknown) {
    if (this.state === 'Connected') this.events.get(event)?.forEach((handler) => handler(data))
  }
}

const phaseId = 'mock-phase'

type RunListener = (recipeId: string, event: string, payload: unknown) => void

function createMockServer() {
  return {
    statistics: createMockStatistics(Date.now()),
    run: null as RunningRecipe | null,
    mode: 'manual' as ControlMode,
    globalSpeed: 0.8,
    controlManagerEnabled: true,
    handGuide: { left: false, right: false },
    robotStateListeners: new Set<() => void>(),
    magnets: { left: false, right: false },
    magnetListeners: new Set<() => void>(),
    recipeParameters: new Map(recipes.map(({ recipeId }) => [
      recipeId, sampleParameters.map((parameter) => ({ ...parameter })),
    ])),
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
    fieldMapping: mockFieldMapping,
    createApi(baseUrl, signal) {
      const server = getServer(baseUrl)

      function getRecipeParameters(recipeId: string) {
        const parameters = server.recipeParameters.get(recipeId)
        if (!parameters) throw new HttpResponseError(404, messages.mockRecipeMissing)
        return parameters
      }

      function checkRunning(recipeId: string) {
        signal.throwIfAborted()
        if (server.run?.recipeId !== recipeId) throw new HttpResponseError(404, messages.mockRecipeNotRunning)
        return server.run
      }

      function sendRunEvent(recipeId: string, event: string, payload: unknown = { recipe: { recipeId } }) {
        server.runListeners.forEach((listener) => listener(recipeId, event, payload))
      }

      return {
        async readProductionSummary(id, requestSignal) {
          signal.throwIfAborted()
          requestSignal.throwIfAborted()
          return server.statistics.summary(id)
        },
        async readDailyStatistics(id, range, requestSignal) {
          signal.throwIfAborted()
          requestSignal.throwIfAborted()
          return server.statistics.daily(id, range)
        },
        async readRecentWork(id, requestSignal) {
          requestSignal.throwIfAborted()
          return server.statistics.recent(id)
        },
        async version() {
          signal.throwIfAborted()
          return messages.mockServer
        },
        async recipes() {
          signal.throwIfAborted()
          return recipes.map((recipe) => ({ ...recipe }))
        },
        async controlMode() {
          signal.throwIfAborted()
          return server.mode
        },
        async setControlMode(mode) {
          signal.throwIfAborted()
          if (mode === server.mode) return mode
          if (server.run) throw new HttpResponseError(409)
          server.mode = mode
          server.recipeEventListeners.forEach((handler) => handler.onModeChanged(mode))
          return mode
        },
        async running() {
          signal.throwIfAborted()
          return server.run ? [{ ...server.run }] : []
        },
        async globalSpeed() {
          signal.throwIfAborted()
          return server.globalSpeed
        },
        async setGlobalSpeed(speed) {
          signal.throwIfAborted()
          if (server.run) throw new HttpResponseError(409)
          server.globalSpeed = speed
        },
        async recipePhases() {
          signal.throwIfAborted()
          return new Map([[phaseId, messages.mockPhase]])
        },
        async slaveRegister() {
          signal.throwIfAborted()
          return !server.run ? 0 : server.run.state === 'paused' ? 2 : 1
        },
        async command(action, id, _clientId, speed) {
          signal.throwIfAborted()
          if (action === 'run') {
            if (!server.controlManagerEnabled) throw new HttpResponseError(409, messages.robotInactive)
            if (!recipes.some(({ recipeId }) => recipeId === id)) throw new HttpResponseError(404, messages.mockRecipeMissing)
            if (server.run) throw new HttpResponseError(409, messages.mockRecipeAlreadyRunning)
            server.run = { recipeId: id, state: 'running' }
            server.parameters = getRecipeParameters(id).map((parameter) => ({ ...parameter }))
            server.recipeEventListeners.forEach((handler) => handler.onRunStarted(id))
            sendRunEvent(id, 'BlockStarted', { recipeId: id, phaseId, isBackgroundPhase: false })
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
              sendRunEvent(id, 'BlockStarted', { recipeId: id, phaseId, isBackgroundPhase: false })
              break
            case 'stop':
              if (running.state === 'paused' && speed !== undefined) server.globalSpeed = speed
              server.run = null
              sendRunEvent(id, 'RecipeStopped')
              break
          }
        },
        async recipeParameters(recipeId, readSignal) {
          signal.throwIfAborted()
          readSignal?.throwIfAborted()
          return getRecipeParameters(recipeId).map((parameter) => ({ ...parameter }))
        },
        async saveRecipeParameters(recipeId, changes) {
          signal.throwIfAborted()
          if (server.run?.recipeId === recipeId) throw new HttpResponseError(409, messages.parameterRunStateChanged)
          const parameters = getRecipeParameters(recipeId)
          const updates = changes.map(({ id, value }) => {
            const parameter = parameters.find((candidate) => candidate.id === id)
            if (!parameter) throw new HttpResponseError(404, messages.mockParameterMissing)
            if (!parameter.writable) throw new HttpResponseError(409, messages.mockParameterReadOnly)
            return { parameter, value }
          })
          for (const { parameter, value } of updates) parameter.value = value
        },
        async runtimeParameters(recipeId, readSignal) {
          readSignal?.throwIfAborted()
          checkRunning(recipeId)
          return [
            ...server.parameters.map((parameter) => ({ ...parameter })),
            { id: 'carriage-connected', name: messages.carriageConnection, kind: 'bool', value: true, writable: false },
            { id: 'robot-alarm', name: messages.robotAlarm, kind: 'int', value: 0, writable: false },
            { id: 'carriage-alarm', name: messages.carriageAlarm, kind: 'int', value: 0, writable: false },
          ]
        },
        async saveParameter(recipeId, change) {
          checkRunning(recipeId)
          const parameter = server.parameters.find(({ id }) => id === change.id)
          if (!parameter) throw new HttpResponseError(404, messages.mockParameterMissing)
          if (!parameter.writable) throw new HttpResponseError(409, messages.mockParameterReadOnly)
          parameter.value = change.value
          sendRunEvent(recipeId, 'DynamicParameterChanged', {
            source: { recipeId }, parameterId: change.id, value: change.value,
          })
        },
        async setControlManagerEnabled(enabled) {
          signal.throwIfAborted()
          if (server.run) throw new HttpResponseError(409, messages.manualControlsRequireIdle)
          server.controlManagerEnabled = enabled
          server.robotStateListeners.forEach((listener) => listener())
        },
        async setHandGuide(robot, enabled) {
          signal.throwIfAborted()
          if (server.mode !== 'manual' || server.run) throw new HttpResponseError(409)
          if (!server.controlManagerEnabled) throw new HttpResponseError(409, messages.robotInactive)
          server.handGuide[robot] = enabled
          server.robotStateListeners.forEach((listener) => listener())
        },
        async setMagnet(robot, enabled) {
          signal.throwIfAborted()
          if (server.mode !== 'manual' || server.run) throw new HttpResponseError(409)
          if (!server.controlManagerEnabled) throw new HttpResponseError(409, messages.robotInactive)
          server.magnets[robot] = enabled
          server.magnetListeners.forEach((listener) => listener())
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
      const listener: RunListener = (recipeId, event, payload) => {
        if (subscriptions.has(recipeId)) run.emit(event, payload)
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
      function emitRobotState() {
        robotState.emit('StreamStateResponse', {
          emergencyStop: false,
          maraState: server.controlManagerEnabled ? 'MARA_STATE_IDLE' : 'MARA_STATE_DEACTIVATED',
          robotFlagStates: [
            { robotType: 'ROBOT_TYPE_LEFT', flagType: 'FLAG_TYPE_HAND_GUIDING', value: server.handGuide.left },
            { robotType: 'ROBOT_TYPE_RIGHT', flagType: 'FLAG_TYPE_HAND_GUIDING', value: server.handGuide.right },
          ],
        })
      }
      const robotState = new MockHub({
        stop: () => { server.robotStateListeners.delete(emitRobotState) },
        invoke(method) {
          if (method === 'Subscribe') {
            server.robotStateListeners.add(emitRobotState)
            emitRobotState()
          }
          if (method === 'Unsubscribe') server.robotStateListeners.delete(emitRobotState)
        },
      })
      const clientAccess = new MockHub({
        start: () => clientAccess.emit('AccessStatus', { clientId, state: 'active', position: null }),
      })
      let parameterTimer: ReturnType<typeof setInterval> | undefined
      function emitMagnetParameters() {
        const items = (['left', 'right'] as const).map((arm) => ({
          key: magnetOutputKeys[arm], value: Number(server.magnets[arm]),
        }))
        systemParameter.emit('StreamAllSystemParametersResponse', { items })
      }
      const systemParameter = new MockHub({
        stop() {
          server.magnetListeners.delete(emitMagnetParameters)
          clearInterval(parameterTimer)
          parameterTimer = undefined
        },
        invoke(method) {
          if (method !== 'Subscribe' || parameterTimer !== undefined) return
          server.magnetListeners.add(emitMagnetParameters)
          emitMagnetParameters()
          parameterTimer = setInterval(emitMagnetParameters, 1000)
        },
      })
      return {
        run, robotState, systemParameter, clientAccess, clientId,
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
