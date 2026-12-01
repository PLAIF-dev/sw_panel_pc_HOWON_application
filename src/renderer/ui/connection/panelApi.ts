export type Recipe = { recipeId: string; name: string; type: 'recipe' | 'trainingRecipe' }
export type ControlMode = 'manual' | 'external'
export type RunState = 'running' | 'streamPaused' | 'paused' | 'stopFailed' |
  'breakpointPaused' | 'stopRequested' | 'restarting' | 'finishing'
export type RunningRecipe = { recipeId: string; state: RunState }

class HttpResponseError extends Error {
  constructor(status: number) {
    super(`서버가 요청을 거부했습니다 (HTTP ${status})`)
  }
}

export function connectionError(error: unknown) {
  if (error instanceof HttpResponseError) return error.message
  if (error instanceof DOMException && error.name === 'TimeoutError') return '응답 시간 초과'
  if (error instanceof Error && (error.name === 'SyntaxError' || error instanceof TypeError)) {
    return error.name === 'SyntaxError' ? '서버 응답 형식을 확인해 주세요' : '서버에 접속할 수 없습니다'
  }
  return error instanceof Error ? error.message : '알 수 없는 연결 오류'
}

export function createPanelApi(baseUrl: string, signal: AbortSignal) {
  async function get<T>(path: string): Promise<T> {
    const response = await fetch(`${baseUrl}/api${path}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      redirect: 'error',
    })
    if (!response.ok) throw new HttpResponseError(response.status)
    return response.json() as Promise<T>
  }

  return {
    async version() {
      const data = await get<{ version?: string }>('/version')
      if (typeof data?.version !== 'string' || !data.version.trim()) {
        throw new Error('서버 버전 응답을 확인해 주세요')
      }
      return data.version
    },
    async recipes() {
      const data = await get<Recipe[]>('/recipes/summary')
      if (!Array.isArray(data)) throw new Error('레시피 목록 응답 형식이 올바르지 않습니다')
      return data.filter((recipe) => recipe?.type === 'recipe' && recipe.recipeId && recipe.name)
    },
    async controlMode() {
      const data = await get<{ mode: ControlMode }>('/recipe-control-mode')
      if (data?.mode !== 'manual' && data?.mode !== 'external') throw new Error('알 수 없는 제어 모드')
      return data.mode
    },
    async running() {
      const data = await get<RunningRecipe[]>('/recipes/running')
      if (!Array.isArray(data) || data.some((run) => !run?.recipeId || typeof run.state !== 'string')) {
        throw new Error('실행 상태 응답 형식이 올바르지 않습니다')
      }
      return data
    },
    async proxyConnected() {
      const data = await get<{ connected: boolean }>('/proxy/robot-state-stream/status')
      if (typeof data?.connected !== 'boolean') throw new Error('로봇 프록시 응답 형식이 올바르지 않습니다')
      return data.connected
    },
  }
}
