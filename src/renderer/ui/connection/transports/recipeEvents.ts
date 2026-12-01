import type { PanelRecipeEvents } from '../panelTransport'

const RETRY_DELAY_MS = 3000

function eventRecord(event: Event): Record<string, unknown> {
  if (!(event instanceof MessageEvent) || typeof event.data !== 'string') return {}
  try {
    const data: unknown = JSON.parse(event.data)
    return data !== null && typeof data === 'object' ? data as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

export function createRecipeEvents(baseUrl: string): PanelRecipeEvents {
  return {
    subscribe(handlers) {
      let source: EventSource | null = null
      let retry: ReturnType<typeof setTimeout> | undefined

      function connect() {
        const stream = new EventSource(`${baseUrl}/api/recipes/run-events`)
        source = stream
        stream.addEventListener('open', () => { if (source === stream) handlers.onOpen() })
        stream.addEventListener('error', () => {
          if (source !== stream) return
          handlers.onUnavailable()
          if (stream.readyState === EventSource.CLOSED && source === stream) {
            source = null
            stream.close()
            // EventSource는 CONNECTING 상태에서만 자동으로 재연결한다.
            retry = setTimeout(connect, RETRY_DELAY_MS)
          }
        })
        stream.addEventListener('recipeControlModeChanged', (event) => {
          if (source !== stream) return
          const { mode } = eventRecord(event)
          handlers.onModeChanged(mode === 'manual' || mode === 'external' ? mode : null)
        })
        function runStarted(event: Event) {
          if (source !== stream) return
          const { recipeId } = eventRecord(event)
          handlers.onRunStarted(typeof recipeId === 'string' ? recipeId : null)
        }
        stream.addEventListener('recipeStarted', runStarted)
        stream.addEventListener('recipeDebugStarted', runStarted)
      }

      connect()
      return () => {
        clearTimeout(retry)
        source?.close()
        source = null
      }
    },
  }
}
