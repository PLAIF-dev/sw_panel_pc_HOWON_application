import type { PanelApi } from './panelApi'

export function createRecipePhaseMonitor(
  readNames: PanelApi['recipePhases'],
  isOnline: () => boolean,
  publish: (phases: ReadonlyMap<string, string>) => void,
) {
  const requests = new Map<string, { phaseId: string; names: ReturnType<PanelApi['recipePhases']> }>()
  let phases = new Map<string, string>()

  function clearName(recipeId: string) {
    if (!phases.has(recipeId)) return
    phases = new Map(phases)
    phases.delete(recipeId)
    publish(phases)
  }

  function remove(recipeId: string) {
    requests.delete(recipeId)
    clearName(recipeId)
  }

  return {
    observe(recipeId: string, phaseId: string) {
      const previous = requests.get(recipeId)
      if (previous?.phaseId === phaseId) return

      const request = { phaseId, names: previous?.names ?? readNames(recipeId) }
      requests.set(recipeId, request)
      clearName(recipeId)
      void request.names.then((names) => {
        if (requests.get(recipeId) !== request || !isOnline()) return
        const name = names.get(phaseId)
        if (!name) {
          requests.delete(recipeId)
          return
        }
        phases = new Map(phases).set(recipeId, name)
        publish(phases)
      }).catch(() => {
        if (requests.get(recipeId) === request) requests.delete(recipeId)
      })
    },
    remove,
    retain(isTracked: (recipeId: string) => boolean) {
      for (const recipeId of requests.keys()) {
        if (!isTracked(recipeId)) remove(recipeId)
      }
    },
    reset() {
      requests.clear()
      phases = new Map()
      return phases
    },
  }
}
