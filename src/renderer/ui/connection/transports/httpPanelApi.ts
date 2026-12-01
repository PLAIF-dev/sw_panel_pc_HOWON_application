import { messages } from '../../../../shared/ko-KR'
import type { RobotProxyStatus } from '../../robotProxyStatus'
import { HttpResponseError, type PanelApi, type ControlMode, type ParameterChange, type Recipe, type RecipeCommand, type RunningRecipe, type RuntimeParameter } from '../panelApi'

const commandPaths: Record<RecipeCommand, string> = {
  run: 'run', pause: 'speed-pause', resume: 'speed-resume', stop: 'speed-stop',
}

function parseControlMode(data: { mode?: unknown } | null): ControlMode {
  if (data?.mode !== 'manual' && data?.mode !== 'external') throw new Error(messages.unknownControlMode)
  return data.mode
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

  return {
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
      const response = await request('/recipe-control-mode', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId },
        body: JSON.stringify({ mode }),
      })
      return parseControlMode(await response.json())
    },
    async running() {
      const data = await get<RunningRecipe[]>('/recipes/running')
      if (!Array.isArray(data) || data.some((run) => !run?.recipeId || typeof run.state !== 'string')) {
        throw new Error(messages.invalidRunState)
      }
      return data
    },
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
      const result = await (await request('/mara/global-speed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId },
        body: JSON.stringify({ globalSpeed }),
      })).json() as { success?: boolean; message?: string }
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
      const headers: Record<string, string> = { 'X-Client-Id': clientId }
      if (globalSpeed !== undefined) headers['Content-Type'] = 'application/json'
      await request(`/recipes/${encodeURIComponent(id)}/${commandPaths[command]}`, {
        method: 'POST',
        headers,
        body: globalSpeed === undefined ? undefined : JSON.stringify({ globalSpeed }),
      }, command === 'stop' ? 75_000 : 20_000)
    },
    async runtimeParameters(id: string, readSignal?: AbortSignal) {
      const response = await request(`/runtime-parameters/${encodeURIComponent(id)}`, { signal: readSignal })
      const data = JSON.parse(await response.text(), (key: string, value: unknown, context?: { source?: string }) => {
        // The server uses Int64. Preserve integers JavaScript cannot represent exactly.
        if (key === 'value' && typeof value === 'number' && Number.isInteger(value) &&
          !Number.isSafeInteger(value) && context?.source && /^-?\d+$/.test(context.source)) return context.source
        return value
      }) as { recipeId: string; parameters: RuntimeParameter[] }
      if (data?.recipeId !== id || !Array.isArray(data.parameters) || data.parameters.some((parameter) =>
        typeof parameter?.id !== 'string' || typeof parameter.name !== 'string' || typeof parameter.kind !== 'string' ||
        typeof parameter.writable !== 'boolean')) {
        throw new Error(messages.invalidRuntimeParameters)
      }
      return data.parameters
    },
    async saveParameter(recipeId: string, { id, value }: ParameterChange, clientId: string) {
      await request(`/runtime-parameters/${encodeURIComponent(recipeId)}/${encodeURIComponent(id)}/value`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId },
        body: JSON.stringify({ value }),
      }, 20_000)
    },
    async leaveClientAccess(clientId) {
      const params = new URLSearchParams({ clientId })
      await fetch(`${baseUrl}/api/client-access/leave?${params}`, {
        method: 'POST', keepalive: true, redirect: 'error',
      })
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
