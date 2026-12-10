import { createMockStatistics } from '../src/renderer/ui/connection/transports/mockStatistics.ts'
import { URL } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { aggregateDailyStatistics, statisticsDateLimits, statisticsWeek, validRange } from '../src/renderer/ui/connection/dailyStatistics.ts'
import { readProductionSummary, readRecentWork, readStatistics } from '../src/renderer/ui/connection/transports/readStatistics.ts'

const range = { start: '2025-12-01', end: '2025-12-02' }
const startedAt = '2025-12-02T23:59:50+09:00'
const timestamp = seconds => new Date(Date.parse(startedAt) + seconds * 1000).toISOString()
function run(runId, status = 'completed') {
  return { runId, status, success: status === 'completed', startedAt, completedAt: timestamp(110) }
}
function log(runId, event, seconds, cycle = 1) {
  return { id: [runId, event, seconds, cycle].join('-'), runId, timestamp: timestamp(seconds), data: { cycle, event } }
}
test('시작일에 귀속하고 정상 완료와 오류만 집계하며 없는 날을 채운다', () => {
  const runs = [run('a'), run('b'), run('c'), run('d', 'error'), run('e', 'userStopped'), run('f', 'interrupted'), run('g', 'paused')]
  const logs = [
    log('a', 'cycle-start', 0), log('a', 'cycle-end', 80), log('a', 'cycle-end', 80),
    log('b', 'cycle-end', 100), log('b', 'cycle-start', 0), log('c', 'cycle-start', 0),
    log('d', 'cycle-start', 0), log('d', 'cycle-end', 50),
  ]
  const rows = aggregateDailyStatistics(range, [...runs, runs[0]], logs)
  assert.deepEqual(rows, [
    { date: range.end, production: 3, errors: 1, averageSeconds: 90, minSeconds: 80, maxSeconds: 100 },
    { date: range.start, production: 0, errors: 0, averageSeconds: null, minSeconds: null, maxSeconds: null },
  ])
})
test('한 실행의 반복 사이클과 잘못된 경계를 구별한다', () => {
  const logs = [1, 2, 3, 4].flatMap(cycle => [log('a', 'cycle-start', 2, cycle), log('a', 'cycle-end', cycle + 2, cycle)])
  logs.push(log('a', 'cycle-start', 0, 3), log('a', 'cycle-start', 1, 4))
  logs.push(log('a', 'cycle-start', 9, 5), log('a', 'cycle-end', 1, 5))
  const [row] = aggregateDailyStatistics(range, [run('a')], logs)
  assert.deepEqual([row.production, row.averageSeconds, row.minSeconds, row.maxSeconds], [1, 1.5, 1, 2])
})
test('이력과 CT 로그 페이지를 끝까지 읽고 자정 이후 이벤트를 포함한다', async () => {
  const paths = []
  const pages = [
    { items: [run('d', 'error')], hasNext: true }, { items: [run('a')], hasNext: false },
    { items: [log('a', 'cycle-start', 0)], hasMore: true }, { items: [log('a', 'cycle-end', 80)], hasMore: false },
  ]
  const [row] = await readStatistics('a/b', range, async path => {
    paths.push(new URL(path, 'http://mock'))
    return { json: async () => pages.shift() }
  })
  assert.equal(paths[1].searchParams.get('page'), '2')
  assert.equal(paths[0].searchParams.get('recipeId'), 'a/b')
  assert.equal(paths[3].searchParams.get('after'), timestamp(0))
  assert.ok(Date.parse(paths[2].searchParams.get('to')) > Date.parse(timestamp(80)))
  assert.deepEqual([row.production, row.errors, row.averageSeconds], [1, 1, 80])
})
test('일자별 CT는 정상 완료 실행의 CSV와 기존 로그를 함께 집계한다', async () => {
  function csvLog(runId, end) {
    return { id: runId + '-csv', runId, timestamp: timestamp(end), tags: ['recent-work-csv'], data: null,
      message: [timestamp(0), '"PL20 2층, PL30 2층"', '"PL20 11번, PL30 22번"', timestamp(1), timestamp(2),
        '"PL40 3층, PL50 1층"', '"PL40 21번, PL50 21번"', timestamp(3), '1층', '7번 3단', timestamp(4), timestamp(end)].join(',') }
  }
  const csv = csvLog('csv', 20)
  const [row] = await readStatistics('selected', range, async path => {
    const url = new URL(path, 'http://mock')
    if (url.pathname === '/recipe-runs') {
      return { json: async () => ({ items: [run('legacy'), run('csv'), run('invalid'), run('error', 'error')], hasNext: false }) }
    }
    assert.deepEqual(url.searchParams.getAll('tags'), ['ct', 'recent-work-csv'])
    assert.equal(url.searchParams.get('mode'), 'run')
    assert.equal(url.searchParams.get('category'), 'user')
    const items = [log('legacy', 'cycle-start', 0), log('legacy', 'cycle-end', 10),
      csvLog('legacy', 10), csv, csv, csvLog('invalid', 1), csvLog('error', 100)]
    return { json: async () => ({ items, hasMore: false }) }
  })
  assert.deepEqual(row, { date: range.end, production: 3, errors: 1, averageSeconds: 15, minSeconds: 10, maxSeconds: 20 })
})
test('한국 시간 자정을 기준으로 오늘을 포함한 최근 30일만 허용한다', () => {
  const midnight = Date.parse('2026-01-01T00:00:00+09:00')
  const limits = statisticsDateLimits(midnight)
  assert.deepEqual(limits, { start: '2025-12-03', end: '2026-01-01' })
  assert.equal(statisticsDateLimits(midnight - 1).start, '2025-12-02')
  assert.ok(validRange(limits, limits))
  assert.equal(validRange({ start: '2025-12-02', end: '2025-12-03' }, limits), false)
  assert.equal(validRange({ start: '2026-01-01', end: '2026-01-02' }, limits), false)
  assert.equal(validRange({ start: '2025-12-04', end: '2025-12-03' }, limits), false)
})
test('PA10·PA20 모의 로딩 네 구간을 전체 CT 7.5초 한 건으로 집계한다', () => {
  const read = createMockStatistics(Date.parse(startedAt)).daily
  const [row] = read('mock-recipe', range)
  assert.deepEqual([row.production, row.errors, row.averageSeconds, row.minSeconds, row.maxSeconds], [1, 1, 7.5, 7.5, 7.5])
  assert.equal(read('mock-secondary-recipe', range)[0].production, 0)
})

test('오늘 수량은 시작일 기준, 최근 CT는 날짜와 무관하게 마지막 유효 종료 기준', async () => {
  const now = new Date().toISOString()
  const old = run('old')
  const today = [run('ok'), run('bad', 'error'), run('stop', 'userStopped')]
    .map(item => ({ ...item, startedAt: now }))
  const logs = [log('old', 'cycle-start', 0), log('old', 'cycle-end', 20),
    log('old', 'cycle-start', 30, 2), log('old', 'cycle-end', 40, 2)]
  const summary = await readProductionSummary('selected', async path => {
    const url = new URL(path, 'http://mock')
    const params = url.searchParams
    let data
    if (url.pathname === '/recipe-runs') data = { items: today, hasNext: false }
    else if (url.pathname === '/recipe-runs/bad') data = today[1]
    else if (url.pathname === '/recipe-runs/old') data = old
    else if (params.get('runId') === 'old') data = { items: logs, hasMore: false }
    else {
      assert.equal(params.get('recipeId'), 'selected')
      assert.equal(params.get('order'), 'desc')
      data = params.has('to') ? { items: logs.toReversed(), hasMore: false }
        : { items: [log('bad', 'cycle-end', 90)], hasMore: true }
    }
    return { json: async () => data }
  })
  assert.deepEqual(summary, { production: 1, errors: 1, latestSeconds: 10 })
})

test('모의 생산 모니터는 선택 레시피별로 집계하고 CT가 없으면 null을 반환한다', () => {
  const stats = createMockStatistics(Date.parse(startedAt))
  assert.deepEqual(stats.summary('mock-recipe'), { production: 0, errors: 0, latestSeconds: 7.5 })
  assert.deepEqual(stats.summary('mock-secondary-recipe'), { production: 0, errors: 0, latestSeconds: null })
})

test('주 선택은 월이 바뀌어도 이어지며 보관 기간 경계에서만 잘린다', () => {
  const limits = { start: '2026-11-10', end: '2026-12-09' }
  assert.deepEqual(statisticsWeek(Date.parse('2026-11-10'), limits), { start: '2026-11-10', end: '2026-11-14' })
  assert.deepEqual(statisticsWeek(Date.parse('2026-11-30'), limits), { start: '2026-11-29', end: '2026-12-05' })
  assert.deepEqual(statisticsWeek(Date.parse('2026-12-01'), limits), { start: '2026-11-29', end: '2026-12-05' })
  assert.deepEqual(statisticsWeek(Date.parse('2026-12-09'), limits), { start: '2026-12-06', end: '2026-12-09' })
})

test('최근 작업은 레시피 로그 전체를 조회하고 운영 사용자 로그의 사이클만 표시한다', async () => {
  function workLog(runId, event, time, fields = {}) {
    const entry = log(runId, event, time, 0)
    return { ...entry, mode: 'run', category: 'user', tags: event.startsWith('loading') ? ['ct', 'recent-work'] : ['ct'], data: { ...entry.data, ...fields } }
  }
  const paired = { jig: 'PA10 지그', station: 'PL20, PL30' }
  const single = { jig: 'PA20 지그', station: 'PL60' }
  const pages = [
    { hasMore: true, items: [
      { ...workLog('debug', 'cycle-end', 25), mode: 'debug' },
      { ...workLog('debug', 'cycle-start', 24), mode: 'debug' },
      { ...workLog('block', 'cycle-end', 23), category: 'block' },
      { ...workLog('block', 'cycle-start', 22), category: 'block' },
    ] },
    { hasMore: true, items: [workLog('b', 'cycle-end', 18), workLog('b', 'loading-end', 15, paired)] },
    { hasMore: false, items: [
      workLog('b', 'loading-start', 13, { ...paired, position: 'PL20: 2층 11번, PL30: 1층 43번' }),
      workLog('b', 'cycle-start', 10), workLog('a', 'cycle-end', 7),
      workLog('a', 'loading-start', 3, { ...single, position: '1층 2행 2열 3단' }),
      workLog('a', 'cycle-start', 0),
    ] },
  ]
  const requests = []
  const rows = await readRecentWork('selected', async path => {
    requests.push(new URL(path, 'http://mock').searchParams)
    return { json: async () => pages.shift() }
  })
  assert.deepEqual(Object.fromEntries(requests[0]), { recipeId: 'selected', order: 'desc', limit: '1000' })
  assert.equal(requests[1].get('to'), timestamp(22))
  assert.equal(requests[2].get('to'), timestamp(15))
  assert.deepEqual(rows.map(row => row.seconds), [8, 7])
  assert.deepEqual(rows[0].loading[paired.station], { seconds: 2, positions: [
    { station: 'PL20', floor: '2층', cell: '11번' }, { station: 'PL30', floor: '1층', cell: '43번' },
  ] })
  assert.equal(rows[1].loading.PL60, undefined)
})

test('최근 작업은 서버의 CSV 메시지를 읽고 시간 차이와 인용된 셀을 표에 전달한다', async () => {
  const csv = [
    '2026-12-10T06:32:08.048+00:00', '"PL20 2층, PL30 2층"', '"PL20 11번, PL30 22번"',
    '2026-12-10T06:32:08.311+00:00', '2026-12-10T06:32:08.811+00:00',
    '"PL40 3층, PL50 1층"', '"PL40 21번, PL50 21번"', '2026-12-10T06:32:09.562+00:00',
    '1층', '7번 3단', '2026-12-10T06:32:10.562+00:00', '2026-12-10T06:32:10.763+00:00',
  ].join(',')
  const entry = { id: 'csv', runId: 'sample', timestamp: '2026-12-10T06:32:10.765Z', mode: 'run',
    category: 'user', tags: ['user', 'recent-work-csv'], data: null, message: csv }
  const data = {
    items: [
      entry, entry,
      { ...entry, id: 'debug', mode: 'debug' },
      { ...entry, id: 'untagged', tags: ['user'] },
      { ...entry, id: 'extra-column', message: csv + ',' },
      { ...entry, id: 'broken-quote', message: csv.replace('2층"', '2층') },
      { ...entry, id: 'out-of-order', message: csv.replace('10.763+00:00', '10.461+00:00') },
    ],
    hasMore: false,
  }
  const rows = await readRecentWork('selected', async () => ({ json: async () => data }))
  assert.deepEqual(rows, [{
    id: 'csv', startedAt: Date.parse('2026-12-10T15:32:08.048+09:00'), seconds: 2.715,
    loading: {
      'PL20, PL30': { seconds: 0.263, positions: [
        { station: 'PL20', floor: '2층', cell: '11번' }, { station: 'PL30', floor: '2층', cell: '22번' },
      ] },
      PL10: { seconds: 0.500, positions: [] },
      'PL40, PL50': { seconds: 0.751, positions: [
        { station: 'PL40', floor: '3층', cell: '21번' }, { station: 'PL50', floor: '1층', cell: '21번' },
      ] },
      PL60: { seconds: 1.000, positions: [{ station: 'PL60', floor: '1층', cell: '7번 · 3단' }] },
    },
  }])

  const shared = csv.replace('"PL20 2층, PL30 2층","PL20 11번, PL30 22번"', '2층,11번')
    .replace('"PL40 3층, PL50 1층","PL40 21번, PL50 21번"', '3층,21번')
  const [sharedRow] = await readRecentWork('selected', async () => ({
    json: async () => ({ items: [{ ...entry, message: shared }], hasMore: false }),
  }))
  assert.equal(sharedRow.seconds, rows[0].seconds)
  assert.deepEqual(sharedRow.loading['PL20, PL30'].positions, [
    { station: 'PL20', floor: '2층', cell: '11번' }, { station: 'PL30', floor: '2층', cell: '11번' },
  ])
  assert.deepEqual(sharedRow.loading['PL40, PL50'].positions, [
    { station: 'PL40', floor: '3층', cell: '21번' }, { station: 'PL50', floor: '3층', cell: '21번' },
  ])
})

test('최근 작업은 행열 문자열과 기존 분리 좌표에 같은 표시 단위를 붙인다', async () => {
  const messageFor = (first, second, last) => [
    timestamp(0), '2', first, timestamp(1), timestamp(2), '3', second, timestamp(3),
    '1', last, timestamp(4), timestamp(5),
  ].join(',')
  const entry = { id: 'numeric', runId: 'sample', timestamp: timestamp(5), mode: 'run',
    category: 'user', tags: ['recent-work-csv'] }
  const read = message => readRecentWork('selected', async () => ({
    json: async () => ({ items: [{ ...entry, message }], hasMore: false }),
  }))
  const [row] = await read(messageFor('11', '21', '11|3'))
  assert.deepEqual(await read(messageFor('1|1', '2|1', '1|1|3')), [row])
  assert.equal(row.seconds, 5)
  assert.deepEqual(row.loading['PL20, PL30'].positions, [
    { station: 'PL20', floor: '2층', cell: '11번' }, { station: 'PL30', floor: '2층', cell: '11번' },
  ])
  assert.deepEqual(row.loading['PL40, PL50'].positions, [
    { station: 'PL40', floor: '3층', cell: '21번' }, { station: 'PL50', floor: '3층', cell: '21번' },
  ])
  assert.deepEqual(row.loading.PL60.positions, [{ station: 'PL60', floor: '1층', cell: '11번 · 3단' }])
})
