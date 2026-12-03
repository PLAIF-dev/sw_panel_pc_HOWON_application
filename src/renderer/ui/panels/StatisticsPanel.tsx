import { usePagination } from '../components/usePagination'
import { PageControls } from '../components/PageControls'
import { useEffect, useState } from 'react'
import { defaultRange, statisticsDateLimits, validRange, type DailyStatistics } from '../connection/dailyStatistics'
import { connectionError, type PanelApi, type Recipe } from '../connection/panelApi'
import { TouchButton } from '../components/TouchButton'
import { messages } from '../../../shared/ko-KR'
import { CalendarField } from '../components/CalendarField'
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
  const limits = statisticsDateLimits()
  const valid = validRange(draft, limits)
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
  const rows = current?.rows ?? []
  const pagination = usePagination(rows.length, 10)
  const recipeName = recipe?.name ?? messages.unselected
  return (
    <PanelGrid panel="statistics" blocks={{
      'statistics-table': (
        <PanelSection className="statistics-panel" title={messages.dailyStatistics} titleLevel={1}
          description={messages.statisticsExplanation}
          detail={<div className="stats-recipe">
            <small>{messages.statisticsRecipe}</small>
            <button type="button" onClick={event => event.currentTarget.focus()}>{recipeName}</button>
            <span aria-hidden="true">{recipeName}</span>
          </div>}>
          <form className="statistics-range" onSubmit={event => {
            event.preventDefault()
            if (validRange(draft) && connected && recipeId) { pagination.setPage(1); setRange({ ...draft }) }
          }}>
            <CalendarField limits={limits} label={messages.startDate} value={draft.start} onChange={start => setDraft({ ...draft, start })} />
            <CalendarField limits={limits} label={messages.endDate} value={draft.end} onChange={end => setDraft({ ...draft, end })} />
            {!valid && <span role="alert">{messages.invalidStatisticsRange}</span>}
            <TouchButton type="submit" disabled={!valid || !connected || !recipeId}>{messages.queryStatistics}</TouchButton>
          </form>
          <DataTable
            label={messages.dailyStatistics}
            columns={columns}
            rows={rows.slice(pagination.offset, pagination.end)}
            rowKey={(row) => row.date}
            status={status}
          />
          {!status && <PageControls {...pagination} onChange={pagination.setPage} />}
        </PanelSection>
      ),
    }} />
  )
}
