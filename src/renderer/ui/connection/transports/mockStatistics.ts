import { aggregateDailyStatistics, type CycleLog, type DateRange, type HistoryRun } from '../dailyStatistics.ts'

// 첨부 레시피의 PL20·PL30 timeWait(각 1500ms)를 실행한 단순 로그 예시.
const events = [
  [0, 'cycle-start'], [0, 'jig-start'], [0, 'loading-start'],
  [1500, 'loading-end'], [1500, 'loading-start'], [3000, 'loading-end'],
  [3000, 'jig-end'], [3000, 'cycle-end'],
] as const

export function createMockStatistics(now: number) {
  const start = now - 10_000
  const iso = (offset: number) => new Date(start + offset).toISOString()
  const runs: HistoryRun[] = [
    { runId: 'sample', startedAt: iso(0), completedAt: iso(3000), status: 'completed', success: true },
    { runId: 'sample-error', startedAt: iso(-60000), status: 'error', success: false },
  ]
  const logs: CycleLog[] = events.map(([offset, event], i) => ({
    id: String(i), runId: 'sample', timestamp: iso(offset), data: { event, cycle: 1 },
  }))
  return (recipeId: string, range: DateRange) => recipeId === 'mock-recipe'
    ? aggregateDailyStatistics(range, runs, logs)
    : aggregateDailyStatistics(range, [], [])
}
