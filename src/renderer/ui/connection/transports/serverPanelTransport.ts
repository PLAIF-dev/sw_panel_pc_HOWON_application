import { HubConnectionBuilder } from '@microsoft/signalr'
import type { PanelHub, PanelTransportFactory } from '../panelTransport'
import { createRecipeEvents } from './recipeEvents'
import { createHttpPanelApi } from './httpPanelApi'

const clientId = Array.from(crypto.getRandomValues(new Uint8Array(16)),
  (value) => value.toString(16).padStart(2, '0')).join('')

function createHub(url: string, nextRetryDelay: (elapsedMilliseconds: number) => number): PanelHub {
  return new HubConnectionBuilder()
    .withUrl(url, { timeout: 5000 })
    .withAutomaticReconnect({ nextRetryDelayInMilliseconds: ({ elapsedMilliseconds }) => nextRetryDelay(elapsedMilliseconds) })
    .build()
}

const streamRetryDelay = (elapsed: number) => elapsed < 60_000 ? 2000 : 10_000

export const serverPanelTransport: PanelTransportFactory = {
  createApi: createHttpPanelApi,
  createHubs(baseUrl) {
    const params = new URLSearchParams({ clientId })
    return {
      clientId,
      recipeEvents: createRecipeEvents(baseUrl),
      run: createHub(`${baseUrl}/hubs/run`, streamRetryDelay),
      robotState: createHub(`${baseUrl}/hubs/robot-state`, streamRetryDelay),
      systemParameter: createHub(`${baseUrl}/hubs/system-parameter`, streamRetryDelay),
      clientAccess: createHub(`${baseUrl}/hubs/client-access?${params}`, () => 2000),
    }
  },
}
