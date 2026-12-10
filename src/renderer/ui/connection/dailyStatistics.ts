import { readRecentWorkCsv, recentWorkCsvTag } from './recentWorkCsv.ts'

export type DateRange = { start: string; end: string }
export type DailyStatistics = {
  date: string
  production: number
  errors: number
  averageSeconds: number | null
  minSeconds: number | null
  maxSeconds: number | null
}
export type ProductionSummary = { production: number; errors: number; latestSeconds: number | null }
export type HistoryRun = { runId: string; startedAt: string; completedAt?: string | null; status: string; success: boolean | null }
export type CycleLog = {
  id: string
  runId: string
  timestamp: string
  category?: string
  mode?: string
  tags?: string[]
  message?: string | null
  data?: { event?: unknown; cycle?: unknown; jig?: unknown; station?: unknown; position?: unknown } | null
}

const day = 86_400_000
const kstOffset = 9 * 3_600_000
export function koreanDate(time = Date.now()) {
  return new Date(time + kstOffset).toISOString().slice(0, 10)
}
export function statisticsDateLimits(now = Date.now()): DateRange {
  return { start: koreanDate(now - 29 * day), end: koreanDate(now) }
}
export function weekStart(time: number) {
  return time - new Date(time).getUTCDay() * day
}

export function statisticsWeek(time: number, limits: DateRange): DateRange {
  const start = new Date(weekStart(time)).toISOString().slice(0, 10)
  const end = new Date(weekStart(time) + 6 * day).toISOString().slice(0, 10)
  return { start: start < limits.start ? limits.start : start, end: end > limits.end ? limits.end : end }
}
export function dateBounds(range: DateRange) {
  return { from: Date.parse(range.start + 'T00:00:00+09:00'), to: Date.parse(range.end + 'T23:59:59.999+09:00') }
}
export function validRange(range: DateRange, limits = statisticsDateLimits()) {
  const { from, to } = dateBounds(range)
  return Number.isFinite(from) && Number.isFinite(to) && koreanDate(from) === range.start &&
    koreanDate(to) === range.end && from <= to && range.start >= limits.start && range.end <= limits.end
}

export function aggregateDailyStatistics(range: DateRange, runs: HistoryRun[], logs: CycleLog[]): DailyStatistics[] {
  const rows = new Map<string, DailyStatistics>()
  const { from, to } = dateBounds(range)
  for (let time = to; time >= from; time -= day) {
    const date = koreanDate(time)
    rows.set(date, { date, production: 0, errors: 0, averageSeconds: null, minSeconds: null, maxSeconds: null })
  }
  const completed = new Map<string, DailyStatistics>()
  for (const run of new Map(runs.map(run => [run.runId, run])).values()) {
    const row = rows.get(koreanDate(Date.parse(run.startedAt)))
    if (!row) continue
    if (run.status === 'error') row.errors++
    if (run.status === 'completed' && run.success === true) {
      row.production++
      completed.set(run.runId, row)
    }
  }

  const totals = new Map<string, { seconds: number; count: number }>()
  for (const { runId, seconds } of dailyCycles(logs)) {
    const row = completed.get(runId)
    if (!row) continue
    row.minSeconds = Math.min(row.minSeconds ?? seconds, seconds)
    row.maxSeconds = Math.max(row.maxSeconds ?? seconds, seconds)
    const total = totals.get(row.date) ?? { seconds: 0, count: 0 }
    total.seconds += seconds
    total.count++
    totals.set(row.date, total)
    row.averageSeconds = total.seconds / total.count
  }
  return [...rows.values()]
}

function* dailyCycles(logs: CycleLog[]) {
  const boundaries = new Set<string>()
  for (const cycle of measuredCycles(logs)) {
    boundaries.add(JSON.stringify([cycle.runId, cycle.start, cycle.end]))
    yield cycle
  }

  const seen = new Set<string>()
  for (const log of logs) {
    if (!log.tags?.includes(recentWorkCsvTag) || seen.has(log.id)) continue
    const csv = readRecentWorkCsv(log.message)
    if (!csv) continue
    seen.add(log.id)
    const start = csv.times[0]
    const end = csv.times[5]
    if (boundaries.has(JSON.stringify([log.runId, start, end]))) continue
    yield { runId: log.runId, seconds: (end - start) / 1000 }
  }
}

// CT 표본은 같은 실행·사이클의 시작과 종료가 각각 한 번 확인된 경우에만 유효하다.
export function* measuredCycles(logs: CycleLog[]) {
  const cycles = new Map<string, { runId: string; start?: number; end?: number; ambiguous?: boolean }>()
  const seen = new Set<string>()
  for (const log of logs) {
    const { event, cycle } = log.data ?? {}
    if (seen.has(log.id) || (event !== 'cycle-start' && event !== 'cycle-end')) continue
    if (typeof cycle !== 'number' && (typeof cycle !== 'string' || !cycle.trim())) continue
    seen.add(log.id)
    const key = JSON.stringify([log.runId, cycle])
    const pair = cycles.get(key) ?? { runId: log.runId }
    const boundary = event === 'cycle-start' ? 'start' : 'end'
    if (pair[boundary] !== undefined) pair.ambiguous = true
    pair[boundary] = Date.parse(log.timestamp)
    cycles.set(key, pair)
  }
  for (const { runId, start, end, ambiguous } of cycles.values()) {
    if (ambiguous || start === undefined || end === undefined) continue
    const seconds = (end - start) / 1000
    if (!Number.isFinite(seconds) || seconds < 0) continue
    yield { runId, start, end, seconds }
  }
}
