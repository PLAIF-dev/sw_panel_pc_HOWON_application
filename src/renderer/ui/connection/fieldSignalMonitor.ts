import {
  parameterSignal, recipeMapping, unknownFieldSignals, type FieldMapping, type FieldSignals,
} from './fieldSignals'
import type { PanelApi } from './panelApi'
import type { RobotProxyStatus } from '../robotProxyStatus'

type FieldRun = string | null | undefined

export function createFieldSignalMonitor(
  api: Pick<PanelApi, 'slaveRegister' | 'runtimeParameters'>,
  mapping: FieldMapping,
  publish: (signals: FieldSignals) => void,
  onRequestError: (error: unknown) => void,
) {
  let enabled = false
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let signals = unknownFieldSignals
  let recipeId: FieldRun
  let recipeRevision = 0
  let proxy: RobotProxyStatus = 'unknown'

  function update(next: FieldSignals) {
    if (signals.operation === next.operation && signals.carriageConnection === next.carriageConnection &&
      signals.robotAlarm === next.robotAlarm && signals.carriageAlarm === next.carriageAlarm) return
    signals = next
    publish(next)
  }

  async function poll() {
    const epoch = generation
    const revision = recipeRevision
    const config = recipeId ? recipeMapping(mapping, recipeId) : undefined
    const operation = mapping.operation
    const isCurrent = () => enabled && epoch === generation
    const reportError = (error: unknown) => { if (isCurrent()) onRequestError(error) }
    const [rawOperation, parameters] = await Promise.all([
      operation && api.slaveRegister(operation).catch((error) => {
        reportError(error)
        return undefined
      }),
      recipeId && (config?.carriageConnection || config?.robotAlarm || config?.carriageAlarm)
        ? api.runtimeParameters(recipeId).catch((error) => {
          reportError(error)
          return []
        }) : [],
    ])
    if (!isCurrent()) return

    const carriageConnection = parameterSignal(config?.carriageConnection, parameters)
    update({
      ...signals,
      operation: operation?.values.find(([raw]) => raw === rawOperation)?.[1] ?? 'unknown',
      ...(revision === recipeRevision && recipeId ? {
        carriageConnection,
        robotAlarm: proxy === 'connected' ? parameterSignal(config?.robotAlarm, parameters) : 'unknown',
        carriageAlarm: carriageConnection === 'connected' ? parameterSignal(config?.carriageAlarm, parameters) : 'unknown',
      } : {}),
    })
    timer = setTimeout(() => { void poll() }, 1000)
  }

  return {
    start() {
      if (enabled || (!mapping.operation && Object.keys(mapping.recipes).length === 0)) return
      enabled = true
      void poll()
    },
    stop() {
      enabled = false
      generation++
      clearTimeout(timer)
      recipeId = undefined
      proxy = 'unknown'
      signals = unknownFieldSignals
    },
    setRun(next: FieldRun) {
      if (recipeId === next) return
      recipeId = next
      recipeRevision++
      const status = next === null ? 'runOnly' : 'unknown'
      update({ ...signals, carriageConnection: status, robotAlarm: status, carriageAlarm: status })
    },
    setProxy(next: RobotProxyStatus) {
      proxy = next
      if (next !== 'connected') update({ ...signals, robotAlarm: recipeId === null ? 'runOnly' : 'unknown' })
    },
  }
}
