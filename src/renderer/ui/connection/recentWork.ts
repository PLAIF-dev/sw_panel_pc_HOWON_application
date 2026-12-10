import type { CycleLog } from './dailyStatistics.ts'
import { readRecentWorkCsv, recentWorkCsvTag } from './recentWorkCsv.ts'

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

function formatPosition(station: string, floor: string, cell: string, stack?: string): Position {
  return { station, floor: floor + '층', cell: cell + '번' + (stack ? ' · ' + stack + '단' : '') }
}

function parsePosition(station: string, text: string): Position[] {
  const match = /^(\d+)층\s+(?:(\d+)번|(\d+)행\s*(\d+)열|(\d+)\|(\d+)번)(?:\s+(\d+)단)?$/.exec(text)
  if (!match) return []
  const [, floor, cell, row, column, oldRow, oldColumn, stack] = match
  return [formatPosition(station, floor, cell ?? ((row ?? oldRow) + (column ?? oldColumn)), stack)]
}

function readPositions(position: unknown, station: LoadingStation): Position[] {
  if (typeof position !== 'string') return []
  const parts = position.split(/,\s*/)
  return loadingStations[station].positions.flatMap((label) => {
    const part = parts.find((value) => value.startsWith(label + ':'))
    const text = part?.slice(label.length + 1).trim() ?? (parts.length === 1 && station === 'PL60' ? position.trim() : '')
    return parsePosition(label, text)
  })
}

function readCsvPositions(station: LoadingStation, floorColumn: string, cellColumn: string): Position[] {
  const floor = floorColumn.trim()
  const coordinates = station === 'PL60' ? /^(\d+)(?:\|(\d+))?\|(\d+)$/ : /^(\d+)(?:\|(\d+))?$/
  const position = coordinates.exec(cellColumn.trim())
  if (position && /^\d+$/.test(floor)) {
    const [, cellOrRow, column = '', stack] = position
    return loadingStations[station].positions.map(label => formatPosition(label, floor, cellOrRow + column, stack))
  }

  const shared = parsePosition(station, floorColumn + ' ' + cellColumn)[0]
  if (shared) return loadingStations[station].positions.map(label => ({ ...shared, station: label }))
  const floors = floorColumn.split(',').map(value => value.trim())
  const cells = cellColumn.split(',').map(value => value.trim())
  return loadingStations[station].positions.flatMap(label => {
    const prefix = label + ' '
    const labeledFloor = floors.find(value => value.startsWith(prefix))
    const cell = cells.find(value => value.startsWith(prefix))
    return labeledFloor && cell ? parsePosition(label, labeledFloor.slice(prefix.length) + ' ' + cell.slice(prefix.length)) : []
  })
}

function readCsvRow(log: CycleLog): RecentWork | undefined {
  const csv = readRecentWorkCsv(log.message)
  if (!csv) return
  const [, floor10, cell10, , , floor20, cell20, , floor60, cell60] = csv.columns
  const [startedAt, first, second, third, fourth, endedAt] = csv.times
  return {
    id: log.id,
    startedAt,
    seconds: (endedAt - startedAt) / 1000,
    loading: {
      'PL20, PL30': { seconds: (first - startedAt) / 1000, positions: readCsvPositions('PL20, PL30', floor10, cell10) },
      PL10: { seconds: (second - first) / 1000, positions: [] },
      'PL40, PL50': { seconds: (third - second) / 1000, positions: readCsvPositions('PL40, PL50', floor20, cell20) },
      PL60: { seconds: (fourth - third) / 1000, positions: readCsvPositions('PL60', floor60, cell60) },
    },
  }
}

export function recentWorkRows(logs: CycleLog[]): RecentWork[] {
  const cycles = new Map<string, Cycle>()
  const rows: RecentWork[] = []
  const seen = new Set<string>()
  for (const log of logs) {
    if (seen.has(log.id) || !log.runId) continue
    if (log.tags?.includes(recentWorkCsvTag)) {
      const row = readCsvRow(log)
      if (row) {
        seen.add(log.id)
        rows.push(row)
      }
      continue
    }
    const { event, cycle, jig, station } = log.data ?? {}
    if (!(typeof cycle === 'number' ? Number.isFinite(cycle) : typeof cycle === 'string' && cycle.trim())) continue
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

  for (const [id, work] of cycles) {
    const cycle = duration(work.bounds)
    if (!cycle) continue
    const loading: RecentWork['loading'] = {}
    for (const [station, pair] of work.loading) {
      const span = duration(pair)
      if (span && span.start >= cycle.start && span.end <= cycle.end) {
        loading[station] = { seconds: span.seconds, positions: readPositions(pair.start?.data?.position, station) }
      }
    }
    rows.push({ id, startedAt: cycle.start, seconds: cycle.seconds, loading })
  }
  return rows.sort((left, right) => right.startedAt - left.startedAt)
}
