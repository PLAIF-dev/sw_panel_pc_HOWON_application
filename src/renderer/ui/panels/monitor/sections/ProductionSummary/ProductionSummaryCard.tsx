import { messages } from '../../../../../../shared/ko-KR'
import { PanelCard, PanelSection } from '../../../../components/PanelSection'

const metrics = [
  { label: messages.todaysProduction, unit: messages.unitItems },
  { label: messages.todaysErrors, unit: messages.unitEvents, alert: true },
  { label: messages.latestCycleTime, unit: messages.unitSeconds },
]

export function ProductionSummaryCard({ recipeName }: { recipeName?: string }) {
  return (
    <PanelSection className="summary-panel" title={messages.productionMonitor}
      overlay={messages.noProductionData}>
      <div className="selected-recipe-strip"><span>{messages.selectedRecipe}</span><strong>{recipeName ?? messages.unselected}</strong></div>
      <div className="metric-grid">
        {metrics.map(({ label, unit, alert }) => (
          <PanelCard key={label} className={`metric-card${alert ? ' alert' : ''}`}>
            <small>{label}</small>
            <div><strong>—</strong><span>{unit}</span></div>
            <i className="metric-line" />
          </PanelCard>
        ))}
      </div>
    </PanelSection>
  )
}
