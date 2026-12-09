import { readProductionSummary, readRecentWork, readStatistics } from './readStatistics'
import { messages } from '../../../../shared/ko-KR'
import type { RobotProxyStatus } from '../../robotProxyStatus'
import { HttpResponseError, type PanelApi, type ControlMode, type ParameterChange, type Recipe, type RecipeCommand, type RunningRecipe, type RuntimeParameter } from '../panelApi'

const commandPaths: Record<RecipeCommand, string> = {
  run: 'run', pause: 'speed-pause', resume: 'speed-resume', stop: 'speed-stop',
}
const CLIENT_ID_HEADER = 'X-Client-Id'
const WRITE_TIMEOUT_MS = 20_000
const STOP_TIMEOUT_MS = 75_000

function parseControlMode(data: { mode?: unknown } | null): ControlMode {
  if (data?.mode !== 'manual' && data?.mode !== 'external') throw new Error(messages.unknownControlMode)
  return data.mode
}

type RecipeParameter = {
  id: string
  kind: string
  name: string | null
  readOnly?: boolean
  runtimeEditable?: boolean
  value?: unknown
}

const rawJson = (JSON as typeof JSON & { rawJSON?: (source: string) => object }).rawJSON

function exactNumber(source: string | undefined) {
  if (!rawJson || !source) throw new Error(messages.recipeNumberPrecisionUnavailable)
  return rawJson(source)
}

function canEditRecipeParameter(parameter: RecipeParameter) {
  return parameter.runtimeEditable === true && parameter.readOnly !== true &&
    ['int', 'float', 'bool'].includes(parameter.kind)
}

function parseRecipeDetail(data: unknown, id: string) {
  const recipe = data as (Record<string, unknown> & { dynamicParams: RecipeParameter[] }) | null
  if (recipe?.recipeId !== id || !Array.isArray(recipe.dynamicParams) || recipe.dynamicParams.some((parameter) =>
    typeof parameter?.id !== 'string' || typeof parameter.kind !== 'string' ||
    (parameter.name !== null && typeof parameter.name !== 'string'))) {
    throw new Error(messages.invalidRecipeParameters)
  }
  return recipe
}

function recipeParameterValue(parameter: RecipeParameter, value: ParameterChange['value']) {
  if (parameter.kind === 'bool' && typeof value === 'boolean') return value
  if (parameter.kind === 'float' && typeof value === 'number' && Number.isFinite(value)) return value
  if (parameter.kind === 'int') {
    if (typeof value === 'number' && Number.isSafeInteger(value)) return value
    if (typeof value === 'string' && /^-?(0|[1-9]\d*)$/.test(value)) {
      const integer = BigInt(value)
      if (integer >= -(2n ** 63n) && integer < 2n ** 63n) return exactNumber(value)
    }
  }
  throw new Error(messages.recipeParameterChanged)
}

export function createHttpPanelApi(baseUrl: string, signal: AbortSignal): PanelApi {
  async function request(path: string, options: NonNullable<Parameters<typeof fetch>[1]> = {}, timeout = 5000) {
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(timeout), ...(options.signal ? [options.signal] : [])])
    const response = await fetch(`${baseUrl}/api${path}`, {
      ...options,
      signal: requestSignal,
      headers: { Accept: 'application/json', ...options.headers },
      cache: 'no-store',
      redirect: 'error',
    })
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: unknown; detail?: unknown } | null
      const detail = body?.message ?? body?.detail
      throw new HttpResponseError(response.status, typeof detail === 'string' ? detail.slice(0, 500) : undefined)
    }
    return response
  }

  async function get<T>(path: string): Promise<T> {
    return (await request(path)).json() as Promise<T>
  }

  function send(
    path: string,
    method: 'POST' | 'PUT',
    clientId: string,
    body?: Record<string, unknown>,
    timeout?: number,
  ) {
    const headers: Record<string, string> = { [CLIENT_ID_HEADER]: clientId }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    return request(path, { method, headers, body: JSON.stringify(body) }, timeout)
  }

  async function readParameterJson(response: Response): Promise<unknown> {
    return JSON.parse(await response.text(), (key: string, value: unknown, context?: { source?: string }) => {
      // JavaScript 숫자로 정확히 표현할 수 없는 서버의 Int64 값은 문자열로 보존한다.
      if ((key === 'value' || key === 'defaultValue') && typeof value === 'number' && Number.isInteger(value) &&
        !Number.isSafeInteger(value) && context?.source && /^-?\d+$/.test(context.source)) return context.source
      return value
    })
  }

  async function readRunning() {
    const data = await get<RunningRecipe[]>('/recipes/running')
    if (!Array.isArray(data) || data.some((run) => !run?.recipeId || typeof run.state !== 'string')) {
      throw new Error(messages.invalidRunState)
    }
    return data
  }

  return {
    readProductionSummary: (id, signal) => readProductionSummary(id, path => request(path, { signal })),
    readDailyStatistics: (id, range, signal) => readStatistics(id, range, path => request(path, { signal })),
    readRecentWork: (id, signal) => readRecentWork(id, path => request(path, { signal })),
    async version() {
      const data = await get<{ version?: string }>('/version')
      if (typeof data?.version !== 'string' || !data.version.trim()) {
        throw new Error(messages.invalidVersion)
      }
      return data.version
    },
    async recipes() {
      const data = await get<Recipe[]>('/recipes/summary')
      if (!Array.isArray(data)) throw new Error(messages.invalidRecipeCatalog)
      return data.filter((recipe) => recipe?.type === 'recipe' && recipe.recipeId && recipe.name)
    },
    async controlMode() {
      return parseControlMode(await get<{ mode?: unknown }>('/recipe-control-mode'))
    },
    async setControlMode(mode, clientId) {
      const response = await send('/recipe-control-mode', 'PUT', clientId, { mode })
      return parseControlMode(await response.json())
    },
    running: readRunning,
    async globalSpeed() {
      const response = await request('/mara/global-speed', {}, 1500)
      const data = await response.json() as { globalSpeed?: number; result?: { success?: boolean; message?: string } }
      if (data?.result?.success !== true || typeof data.globalSpeed !== 'number' ||
        !Number.isFinite(data.globalSpeed) || data.globalSpeed < 0 || data.globalSpeed > 1) {
        throw new Error(data?.result?.message || messages.speedReadFailed)
      }
      return data.globalSpeed
    },
    async setGlobalSpeed(globalSpeed, clientId) {
      const response = await send('/mara/global-speed', 'POST', clientId, { globalSpeed })
      const result = await response.json() as { success?: boolean; message?: string }
      if (result?.success !== true) throw new Error(result?.message || messages.speedWriteFailed)
    },
    async recipePhases(id) {
      const data = await get<{ recipeId?: string; phases?: { id: string; name: string }[] }>(`/recipes/${encodeURIComponent(id)}`)
      if (data?.recipeId !== id || !Array.isArray(data.phases)) return new Map()
      return new Map(data.phases.filter((phase) =>
        typeof phase?.id === 'string' && typeof phase.name === 'string' && phase.name.trim(),
      ).map(({ id, name }) => [id, name]))
    },
    async slaveRegister({ serviceId, address, registerType }) {
      const data = await get<{ serviceId?: string; values?: { address: number; registerType: string; value: number }[] }>(
        `/modbus-slave-services/${encodeURIComponent(serviceId)}/registers`,
      )
      if (data?.serviceId !== serviceId || !Array.isArray(data.values)) return undefined
      const register = data.values.find((entry) => entry?.address === address && entry.registerType === registerType)
      return typeof register?.value === 'number' && Number.isInteger(register.value) ? register.value : undefined
    },
    async command(command: RecipeCommand, id: string, clientId: string, globalSpeed?: number) {
      const path = `/recipes/${encodeURIComponent(id)}/${commandPaths[command]}`
      const body = globalSpeed === undefined ? undefined : { globalSpeed }
      await send(path, 'POST', clientId, body, command === 'stop' ? STOP_TIMEOUT_MS : WRITE_TIMEOUT_MS)
    },
    async recipeParameters(id, readSignal) {
      const response = await request(`/recipes/${encodeURIComponent(id)}`, { signal: readSignal })
      const data = parseRecipeDetail(await readParameterJson(response), id)
      return data.dynamicParams
        .filter(({ runtimeEditable }) => runtimeEditable === true)
        .map((parameter) => ({
          id: parameter.id, name: parameter.name || parameter.id, kind: parameter.kind,
          value: parameter.value, writable: canEditRecipeParameter(parameter),
        }))
    },
    async saveRecipeParameters(id, changes, clientId) {
      const path = `/recipes/${encodeURIComponent(id)}`
      const response = await request(path)
      const data = parseRecipeDetail(JSON.parse(await response.text(), (
        _key: string, value: unknown, context?: { source?: string },
      ) => {
        // 레시피 전체를 다시 보내므로 블록 설정 등을 포함한 큰 정수도 정확히 보존한다.
        if (typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value)) {
          return exactNumber(context?.source)
        }
        return value
      }), id)
      if (data.type !== 'recipe' || typeof data.name !== 'string' ||
        !Array.isArray(data.phases) || !Array.isArray(data.backgroundPhases)) {
        throw new Error(messages.invalidRecipeParameters)
      }
      for (const { id: parameterId, value } of changes) {
        const parameter = data.dynamicParams.find(({ id }) => id === parameterId)
        if (!parameter || !canEditRecipeParameter(parameter)) throw new Error(messages.recipeParameterChanged)
        parameter.value = recipeParameterValue(parameter, value)
      }
      const running = await readRunning()
      if (running.some(({ recipeId }) => recipeId === id)) throw new Error(messages.parameterRunStateChanged)
      await send(path, 'PUT', clientId, data, WRITE_TIMEOUT_MS)
    },
    async runtimeParameters(id: string, readSignal?: AbortSignal) {
      const response = await request(`/runtime-parameters/${encodeURIComponent(id)}`, { signal: readSignal })
      const data = await readParameterJson(response) as { recipeId: string; parameters: RuntimeParameter[] }
      if (data?.recipeId !== id || !Array.isArray(data.parameters) || data.parameters.some((parameter) =>
        typeof parameter?.id !== 'string' || typeof parameter.name !== 'string' || typeof parameter.kind !== 'string' ||
        typeof parameter.writable !== 'boolean')) {
        throw new Error(messages.invalidRuntimeParameters)
      }
      return data.parameters
    },
    async saveParameter(recipeId: string, { id, value }: ParameterChange, clientId: string) {
      const path = `/runtime-parameters/${encodeURIComponent(recipeId)}/${encodeURIComponent(id)}/value`
      await send(path, 'PUT', clientId, { value }, WRITE_TIMEOUT_MS)
    },
    async leaveClientAccess(clientId) {
      const params = new URLSearchParams({ clientId })
      await fetch(`${baseUrl}/api/client-access/leave?${params}`, {
        method: 'POST', keepalive: true, redirect: 'error',
      })
    },
    async setControlManagerEnabled(enabled, clientId) {
      const response = await send('/mara/control-manager/enabled', 'POST', clientId, { enabled }, WRITE_TIMEOUT_MS)
      const result = await response.json() as { success?: boolean; message?: string } | null
      if (result?.success !== true) throw new Error(result?.message || messages.controlManagerFailed)
    },
    async setHandGuide(robotType, flag, clientId) {
      const response = await send('/mara/robot-flag', 'POST', clientId, { robotType, flagType: 'handGuiding', flag })
      const result = await response.json() as { success?: boolean; message?: string } | null
      if (result?.success !== true) throw new Error(result?.message || messages.handGuideFailed)
    },
    async setMagnet(robotType, value, clientId) {
      const response = await send('/mara/dio', 'POST', clientId, { robotType, channel: 0, output: 0, value })
      const result = await response.json() as { success?: boolean; message?: string } | null
      if (result?.success !== true) throw new Error(result?.message || messages.magnetFailed)
    },
    async proxyStatus(): Promise<RobotProxyStatus> {
      const data = await get<{ connected?: boolean; state?: string }>('/proxy/robot-state-stream/status')
      if (typeof data?.connected !== 'boolean') throw new Error(messages.invalidProxyResponse)
      if (data.connected) return 'connected'
      switch (data.state) {
        case 'connecting':
        case 'reconnecting':
          return 'connecting'
        case 'disconnected':
        case 'stopped':
        case undefined:
          return 'disconnected'
        default:
          return 'unknown'
      }
    },
  }
}
