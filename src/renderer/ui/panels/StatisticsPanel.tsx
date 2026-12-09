import { useEffect, useState } from 'react'
import { statisticsDateLimits, statisticsWeek, type DailyStatistics } from '../connection/dailyStatistics'
import { connectionError, type PanelApi, type Recipe } from '../connection/panelApi'
import { messages } from '../../../shared/ko-KR'
import { StatisticsWeekPicker } from '../components/StatisticsWeekPicker'
import { DataTable, type TableColumn } from '../components/DataTable'
import { PanelSection } from '../components/PanelSection'
import { PanelGrid } from '../layout/PanelGrid'
import { RecentWorkPanel } from './RecentWorkPanel'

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

export function StatisticsPanel({ connected, recipe, read, readRecent }: {
  connected: boolean
  recipe?: Recipe | null
  read: PanelApi['readDailyStatistics']
  readRecent: PanelApi['readRecentWork']
}) {
  const limits = statisticsDateLimits()
  const [range, setRange] = useState(() => statisticsWeek(Date.parse(limits.end), limits))
  const [result, setResult] = useState<{ range: typeof range; rows?: DailyStatistics[]; error?: string }>()
  const recipeId = recipe?.recipeId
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
  const status = !connected ? { kind: 'empty', message: messages.apiRequired } as const
    : !recipeId ? { kind: 'empty', message: messages.selectRecipeInMonitor } as const
    : !current ? { kind: 'loading', message: messages.loadingStatistics } as const
    : current.error !== undefined ? { kind: 'error', message: current.error } as const : undefined
  return (
    <PanelGrid panel="statistics" blocks={{
      'statistics-table': (
        <PanelSection className="statistics-panel daily-statistics-panel" title={messages.dailyStatistics} titleLevel={1}
          titleAccessory={recipe && <span className="recipe-tag">{recipe.name}</span>}
          detail={<StatisticsWeekPicker limits={limits} range={range} disabled={!connected || !recipeId}
            onSelect={(next) => setRange(current => current.start === next.start && current.end === next.end ? current : next)} />}>
          <DataTable
            label={messages.dailyStatistics}
            columns={columns}
            rows={current?.rows ?? []}
            rowKey={(row) => row.date}
            status={status}
          />
        </PanelSection>
      ),
      'recent-work-table': <RecentWorkPanel connected={connected} recipeId={recipeId} read={readRecent} />,
    }} />
  )
}
