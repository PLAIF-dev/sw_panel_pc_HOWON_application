import { aggregateDailyStatistics, dateBounds, type CycleLog, type DateRange, type HistoryRun } from '../dailyStatistics.ts'
import { messages } from '../../../../shared/ko-KR.ts'

export async function readStatistics(recipeId: string, range: DateRange, get: (path: string) => Promise<Response>) {
  const bounds = dateBounds(range)
  const base = { recipeId, mode: 'run', from: new Date(bounds.from).toISOString() }
  const query = new URLSearchParams({ ...base, to: new Date(bounds.to).toISOString(), pageSize: '100' })
  const runs: HistoryRun[] = []
  for (let page = 1; ; page++) {
    query.set('page', String(page))
    const response = await get('/recipe-runs?' + query)
    const data = await response.json()
    if (!Array.isArray(data.items) || typeof data.hasNext !== 'boolean' || (data.hasNext && !data.items.length)) {
      throw new Error(messages.invalidServerResponse)
    }
    runs.push(...data.items)
    if (!data.hasNext) break
  }
  const successful = runs.filter(run => run.status === 'completed' && run.success === true)
  const logs: CycleLog[] = []
  if (successful.length) {
    // 날짜 경계를 넘어 종료된 실행의 마지막 로그까지 한 범위로 읽는다.
    const end = successful.reduce((max, run) => Math.max(max, run.completedAt ? Date.parse(run.completedAt) : Date.now()), bounds.from)
    const logQuery = new URLSearchParams({ ...base, to: new Date(end + 1).toISOString(), category: 'user', tags: 'ct', order: 'asc', limit: '1000' })
    const ids = new Set(successful.map(run => run.runId))
    for (;;) {
      const response = await get('/recipe-logs?' + logQuery)
      const data = await response.json()
      if (!Array.isArray(data.items) || typeof data.hasMore !== 'boolean') throw new Error(messages.invalidServerResponse)
      for (const log of data.items as CycleLog[]) {
        if (ids.has(log.runId) && (log.data?.event === 'cycle-start' || log.data?.event === 'cycle-end')) logs.push(log)
      }
      if (!data.hasMore) break
      const cursor = data.items.at(-1)?.timestamp
      if (!cursor || cursor === logQuery.get('after')) throw new Error(messages.invalidServerResponse)
      logQuery.set('after', cursor)
    }
  }
  return aggregateDailyStatistics(range, runs, logs)
}
