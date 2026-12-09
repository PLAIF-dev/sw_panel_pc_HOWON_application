import type { CycleLog } from './dailyStatistics.ts'

export const loadingStations = {
  'PL20, PL30': { jig: 'PA10 지그', positions: ['PL20', 'PL30'] },
  PL10: { jig: 'PA10 지그', positions: [] },
  'PL40, PL50': { jig: 'PA20 지그', positions: ['PL40', 'PL50'] },
  PL60: { jig: 'PA20 지그', positions: ['PL60'] },
} as const

export type LoadingStation = keyof typeof loadingStations
type Position = { station: string; floor: string; cell: string }
type Loading = { seconds: number; positions: Position[] }
export type RecentWork = {
  id: string
  startedAt: number
  seconds: number
  loading: Partial<Record<LoadingStation, Loading>>
}

type Pair = { start?: CycleLog; end?: CycleLog; ambiguous?: boolean }
type Cycle = { bounds: Pair; loading: Map<LoadingStation, Pair> }

function recordBoundary(pair: Pair, boundary: 'start' | 'end', log: CycleLog) {
  if (pair[boundary]) pair.ambiguous = true
  pair[boundary] = log
}

function duration(pair: Pair) {
  if (pair.ambiguous || !pair.start || !pair.end) return
  const start = Date.parse(pair.start.timestamp)
  const end = Date.parse(pair.end.timestamp)
  if (Number.isFinite(start) && Number.isFinite(end) && end >= start) return { start, end, seconds: (end - start) / 1000 }
}

function readPositions(position: unknown, station: LoadingStation): Position[] {
  if (typeof position !== 'string') return []
  const parts = position.split(/,\s*/)
  return loadingStations[station].positions.flatMap((label) => {
    const part = parts.find((value) => value.startsWith(label + ':'))
    const text = part?.slice(label.length + 1).trim() ?? (parts.length === 1 && station === 'PL60' ? position.trim() : '')
    const match = /^(\d+층)\s+(?:(\d+)번|(\d+)행\s*(\d+)열|(\d+)\|(\d+)번)(?:\s+(\d+단))?$/.exec(text)
    if (!match) return []
    const [, floor, cell, row, column, oldRow, oldColumn, stack] = match
    return [{ station: label, floor, cell: (cell ?? ((row ?? oldRow) + (column ?? oldColumn))) + '번' + (stack ? ' · ' + stack : '') }]
  })
}

export function recentWorkRows(logs: CycleLog[]): RecentWork[] {
  const cycles = new Map<string, Cycle>()
  const seen = new Set<string>()
  for (const log of logs) {
    const { event, cycle, jig, station } = log.data ?? {}
    if (seen.has(log.id) || !log.runId || !(typeof cycle === 'number' ? Number.isFinite(cycle) : typeof cycle === 'string' && cycle.trim())) continue
    const isCycle = event === 'cycle-start' || event === 'cycle-end'
    const isLoading = event === 'loading-start' || event === 'loading-end'
    if (!isCycle && !isLoading) continue
    const id = JSON.stringify([log.runId, cycle])
    const work = cycles.get(id) ?? { bounds: {}, loading: new Map<LoadingStation, Pair>() }
    if (isCycle && log.tags?.includes('ct')) {
      recordBoundary(work.bounds, event === 'cycle-start' ? 'start' : 'end', log)
    } else if (isLoading && log.tags?.includes('recent-work') && typeof station === 'string' && Object.hasOwn(loadingStations, station)) {
      const key = station as LoadingStation
      if (jig !== loadingStations[key].jig) continue
      const pair = work.loading.get(key) ?? {}
      recordBoundary(pair, event === 'loading-start' ? 'start' : 'end', log)
      work.loading.set(key, pair)
    } else {
      continue
    }
    seen.add(log.id)
    cycles.set(id, work)
  }

  return [...cycles].flatMap(([id, work]) => {
    const cycle = duration(work.bounds)
    if (!cycle) return []
    const loading: RecentWork['loading'] = {}
    for (const [station, pair] of work.loading) {
      const span = duration(pair)
      if (span && span.start >= cycle.start && span.end <= cycle.end) {
        loading[station] = { seconds: span.seconds, positions: readPositions(pair.start?.data?.position, station) }
      }
    }
    return [{ id, startedAt: cycle.start, seconds: cycle.seconds, loading }]
  }).sort((left, right) => right.startedAt - left.startedAt)
}
