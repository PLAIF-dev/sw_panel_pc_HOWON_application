import { aggregateDailyStatistics, koreanDate, measuredCycles, type CycleLog, type DateRange, type HistoryRun } from '../dailyStatistics.ts'
import { loadingStations, recentWorkRows, type LoadingStation } from '../recentWork.ts'

const mockLoadings: { station: LoadingStation; offset: number; position?: string }[] = [
  { station: 'PL20, PL30', offset: 0, position: 'PL20: 2층 11번, PL30: 2층 11번' },
  { station: 'PL10', offset: 1500 },
  { station: 'PL40, PL50', offset: 4500, position: 'PL40: 2층 11번, PL50: 2층 11번' },
  { station: 'PL60', offset: 6000, position: 'PL60: 2층 11번 3단' },
]
const cycleMs = 7500

export function createMockStatistics(now: number) {
  const start = now - 10_000
  const iso = (offset: number) => new Date(start + offset).toISOString()
  const runs: HistoryRun[] = [
    { runId: 'sample', startedAt: iso(0), completedAt: iso(cycleMs), status: 'completed', success: true },
    { runId: 'sample-error', startedAt: iso(-60000), status: 'error', success: false },
  ]
  const logs: CycleLog[] = [
    { id: 'start', runId: 'sample', timestamp: iso(0), tags: ['ct'], data: { event: 'cycle-start', cycle: 0 } },
    ...mockLoadings.flatMap(({ station, offset, position }) => ['loading-start', 'loading-end'].map((event, i) => ({
      id: station + event, runId: 'sample', timestamp: iso(offset + i * 1500), tags: ['ct', 'recent-work'],
      data: { event, cycle: 0, station, jig: loadingStations[station].jig, position: i === 0 ? position : undefined },
    }))),
    { id: 'end', runId: 'sample', timestamp: iso(cycleMs), tags: ['ct'], data: { event: 'cycle-end', cycle: 0 } },
  ]
  const daily = (recipeId: string, range: DateRange) => recipeId === 'mock-recipe'
    ? aggregateDailyStatistics(range, runs, logs)
    : aggregateDailyStatistics(range, [], [])
  return {
    daily,
    recent: (recipeId: string) => recipeId === 'mock-recipe' ? recentWorkRows(logs) : [],
    summary(recipeId: string) {
      const today = koreanDate()
      const [row] = daily(recipeId, { start: today, end: today })
      const latest = recipeId === 'mock-recipe' ? [...measuredCycles(logs)].at(-1) : null
      return { production: row.production, errors: row.errors, latestSeconds: latest?.seconds ?? null }
    },
  }
}
