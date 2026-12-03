import { useEffect, useState } from 'react'
import { defaultRange, koreanDate, validRange, type DailyStatistics } from '../connection/dailyStatistics'
import { connectionError, type PanelApi, type Recipe } from '../connection/panelApi'
import { TouchButton } from '../components/TouchButton'
import { messages } from '../../../shared/ko-KR'
import { DataTable, type TableColumn } from '../components/DataTable'
import { PanelSection } from '../components/PanelSection'
import { PanelGrid } from '../layout/PanelGrid'

const fields: Record<keyof DailyStatistics, string> = {
  date: messages.date,
  production: messages.productionCount,
  errors: messages.errorCount,
  averageSeconds: messages.averageCycleTime,
  minSeconds: messages.minimumCycleTime,
  maxSeconds: messages.maximumCycleTime,
}

const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 3 })
const columns: TableColumn<DailyStatistics>[] = (Object.keys(fields) as (keyof DailyStatistics)[]).map((id) => ({
  id,
  title: fields[id],
  render: (row) => typeof row[id] === 'number' ? numberFormat.format(row[id]) : row[id] ?? '—',
}))

export function StatisticsPanel({ connected, recipe, read }: {
  connected: boolean
  recipe?: Recipe | null
  read: PanelApi['readDailyStatistics']
}) {
  const [draft, setDraft] = useState(defaultRange)
  const [range, setRange] = useState(draft)
  const [result, setResult] = useState<{ range: typeof range; rows?: DailyStatistics[]; error?: string }>()
  const recipeId = recipe?.recipeId
  const valid = validRange(draft)
  useEffect(() => {
    if (!connected || !recipeId) return
    const controller = new AbortController()
    void read(recipeId, range, controller.signal).then(rows => {
      if (!controller.signal.aborted) setResult({ range, rows })
    }, error => {
      if (!controller.signal.aborted) setResult({ range, error: connectionError(error) })
    })
    return () => controller.abort()
  }, [connected, recipeId, range, read])
  const current = result?.range === range ? result : undefined
  const status = !connected ? { kind: 'empty', message: messages.checkApiInSettings } as const
    : !recipeId ? { kind: 'empty', message: messages.selectRecipeInMonitor } as const
    : !current ? { kind: 'loading', message: messages.loadingStatistics } as const
    : current.error !== undefined ? { kind: 'error', message: current.error } as const : undefined
  return (
    <PanelGrid panel="statistics" blocks={{
      'statistics-table': (
        <PanelSection className="statistics-panel" title={messages.dailyStatistics} titleLevel={1}
          description={messages.statisticsExplanation}
        >
          <div className="stats-summary">
            <div><small>{messages.statisticsRecipe}</small><strong>{recipe?.name ?? messages.unselected}</strong></div>
          </div>
          <form className="statistics-range" onSubmit={event => {
            event.preventDefault()
            if (valid && connected && recipeId) setRange({ ...draft })
          }}>
            <label>{messages.startDate}<input type="date" required max={koreanDate()} value={draft.start}
              onChange={event => setDraft({ ...draft, start: event.target.value })} /></label>
            <label>{messages.endDate}<input type="date" required max={koreanDate()} value={draft.end}
              onChange={event => setDraft({ ...draft, end: event.target.value })} /></label>
            <TouchButton type="submit" disabled={!valid || !connected || !recipeId}>{messages.queryStatistics}</TouchButton>
            {!valid && <span role="alert">{messages.invalidStatisticsRange}</span>}
          </form>
          <DataTable
            label={messages.dailyStatistics}
            columns={columns}
            rows={current?.rows ?? []}
            rowKey={(row) => row.date}
            status={status}
          />
        </PanelSection>
      ),
    }} />
  )
}
