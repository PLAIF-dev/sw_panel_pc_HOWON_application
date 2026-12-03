import { useEffect, useState } from 'react'
import { connectionError, type PanelApi, type Recipe } from '../../../../connection/panelApi'
import { koreanDate, type ProductionSummary } from '../../../../connection/dailyStatistics'
import type { RecipeRunDisplay } from '../../../../serverConnection'
import { messages } from '../../../../../../shared/ko-KR'
import { PanelCard, PanelSection } from '../../../../components/PanelSection'

const metrics = [
  { field: 'production', alert: false, label: messages.todaysProduction, unit: messages.unitItems },
  { field: 'errors', label: messages.todaysErrors, unit: messages.unitEvents, alert: true },
  { field: 'latestSeconds', alert: false, label: messages.latestCycleTime, unit: messages.unitSeconds },
] as const

const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 3 })

export function ProductionSummaryCard({ recipe, connected, read, runState }: {
  recipe: Recipe | null
  connected: boolean
  read: PanelApi['readProductionSummary']
  runState?: RecipeRunDisplay
}) {
  const recipeId = recipe?.recipeId
  const [summary, setSummary] = useState<ProductionSummary>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    if (!recipeId || !connected) return
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function refresh(id: string) {
      const day = koreanDate()
      try {
        const result = await read(id, abort.signal)
        if (abort.signal.aborted) return
        if (day === koreanDate()) {
          setSummary(result)
          setError(undefined)
        }
      } catch (cause) {
        if (abort.signal.aborted) return
        setError(connectionError(cause))
      }
      const midnight = Date.parse(koreanDate() + 'T00:00:00+09:00') + 86_400_000
      const delay = day === koreanDate() ? Math.min(30_000, midnight - Date.now()) : 0
      timer = setTimeout(() => { void refresh(id) }, delay)
    }
    void refresh(recipeId)
    return () => { abort.abort(); clearTimeout(timer) }
  }, [recipeId, connected, read, runState])
  const overlay = !connected ? messages.checkApiInSettings : !recipe ? messages.noRecipeSelected
    : error ?? (!summary ? messages.loadingStatistics : undefined)
  return (
    <PanelSection className="summary-panel" title={messages.productionMonitor}
      overlay={overlay}>
      <div className="metric-grid">
        {metrics.map(({ field, label, unit, alert }) => (
          <PanelCard key={label} className={`metric-card${alert ? ' alert' : ''}`}>
            <small>{label}</small>
            <div><strong>{summary?.[field] != null && !overlay ? numberFormat.format(summary[field]) : '—'}</strong><span>{unit}</span></div>
            <i className="metric-line" />
          </PanelCard>
        ))}
      </div>
    </PanelSection>
  )
}
