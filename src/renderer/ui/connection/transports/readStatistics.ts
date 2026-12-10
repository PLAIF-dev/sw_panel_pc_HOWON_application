import { aggregateDailyStatistics, dateBounds, koreanDate, measuredCycles, type CycleLog, type DateRange, type HistoryRun } from '../dailyStatistics.ts'
import { recentWorkRows } from '../recentWork.ts'
import { recentWorkCsvTag } from '../recentWorkCsv.ts'
import { messages } from '../../../../shared/ko-KR.ts'

async function readRuns(recipeId: string, range: DateRange, get: (path: string) => Promise<Response>) {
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
  return runs
}

export async function readStatistics(recipeId: string, range: DateRange, get: (path: string) => Promise<Response>) {
  const runs = await readRuns(recipeId, range, get)
  const bounds = dateBounds(range)
  const base = { recipeId, mode: 'run', from: new Date(bounds.from).toISOString() }
  const successful = runs.filter(run => run.status === 'completed' && run.success === true)
  const logs: CycleLog[] = []
  if (successful.length) {
    // 날짜 경계를 넘어 종료된 실행의 마지막 로그까지 한 범위로 읽는다.
    const end = successful.reduce((max, run) => Math.max(max, run.completedAt ? Date.parse(run.completedAt) : Date.now()), bounds.from)
    const logQuery = new URLSearchParams({ ...base, to: new Date(end + 1).toISOString(), category: 'user', tags: 'ct', order: 'asc', limit: '1000' })
    logQuery.append('tags', recentWorkCsvTag)
    const ids = new Set(successful.map(run => run.runId))
    for await (const items of logPages(logQuery, get)) {
      for (const log of items) {
        if (!ids.has(log.runId)) continue
        const event = log.data?.event
        if (log.tags?.includes(recentWorkCsvTag) || event === 'cycle-start' || event === 'cycle-end') logs.push(log)
      }
    }
  }
  return aggregateDailyStatistics(range, runs, logs)
}

async function* logPages(query: URLSearchParams, get: (path: string) => Promise<Response>) {
  const cursorKey = query.get('order') === 'desc' ? 'to' : 'after'
  for (;;) {
    const data = await (await get('/recipe-logs?' + query)).json()
    if (!Array.isArray(data.items) || typeof data.hasMore !== 'boolean') throw new Error(messages.invalidServerResponse)
    yield data.items as CycleLog[]
    if (!data.hasMore) return
    const cursor = data.items.at(-1)?.timestamp
    if (!cursor || cursor === query.get(cursorKey)) throw new Error(messages.invalidServerResponse)
    query.set(cursorKey, cursor)
  }
}

export async function readRecentWork(recipeId: string, get: (path: string) => Promise<Response>) {
  const query = new URLSearchParams({ recipeId, order: 'desc', limit: '1000' })
  const logs: CycleLog[] = []
  for await (const page of logPages(query, get)) {
    for (const log of page) {
      if (log.mode !== 'run' || log.category !== 'user') continue
      const event = log.data?.event
      if (log.tags?.includes(recentWorkCsvTag) ||
          event === 'cycle-start' || event === 'cycle-end' || event === 'loading-start' || event === 'loading-end') logs.push(log)
    }
  }
  return recentWorkRows(logs)
}

async function latestCycle(recipeId: string, get: (path: string) => Promise<Response>) {
  const filters = { recipeId, mode: 'run', category: 'user', tags: 'ct' }
  const checked = new Set<string>()
  let latest: { end: number; seconds: number } | undefined
  // 날짜와 무관하게 종료 로그를 최신순으로 찾고, 해당 실행의 전체 로그로 쌍을 검증한다.
  for await (const items of logPages(new URLSearchParams({ ...filters, order: 'desc', limit: '100' }), get)) {
    for (const log of items) {
      if (latest && Date.parse(log.timestamp) <= latest.end) return latest.seconds
      if (log.data?.event !== 'cycle-end' || checked.has(log.runId)) continue
      checked.add(log.runId)
      let run: HistoryRun
      try {
        run = await (await get('/recipe-runs/' + encodeURIComponent(log.runId))).json()
      } catch (error) {
        // 이력 없이 로그 전용 ID만 기록된 실행은 생산 집계 대상에서 제외한다.
        if (error instanceof Error && 'status' in error && error.status === 404) continue
        throw error
      }
      if (run.status !== 'completed' || run.success !== true) continue
      const logs: CycleLog[] = []
      for await (const page of logPages(new URLSearchParams({ ...filters, runId: run.runId, order: 'asc' }), get)) {
        for (const item of page) if (item.data?.event === 'cycle-start' || item.data?.event === 'cycle-end') logs.push(item)
      }
      for (const cycle of measuredCycles(logs)) {
        if (!latest || cycle.end > latest.end) latest = cycle
      }
    }
  }
  return latest?.seconds ?? null
}

export async function readProductionSummary(recipeId: string, get: (path: string) => Promise<Response>) {
  const today = koreanDate()
  const range = { start: today, end: today }
  const runs = await readRuns(recipeId, range, get)
  const [row] = aggregateDailyStatistics(range, runs, [])
  return { production: row.production, errors: row.errors, latestSeconds: await latestCycle(recipeId, get) }
}
