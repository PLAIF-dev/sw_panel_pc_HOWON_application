import { PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'
import { MonitorCardBody } from '../../MonitorCardBody'

type FavoriteRecipesCardProps = {
  recipes: { recipeId: string; name: string }[]
  selectedId?: string
  connected: boolean
  notice: string
  onSelect: (recipeId: string) => void
}

export function FavoriteRecipesCard({ recipes, selectedId, connected, notice, onSelect }: FavoriteRecipesCardProps) {
  const unavailable = !connected || recipes.length === 0

  return (
    <PanelSection className="favorites-panel" title="즐겨찾기 레시피"
      detail={<span className="counter-badge">{recipes.length} / 4</span>}>
      <MonitorCardBody overlay={unavailable ? { title: '즐겨찾기 선택 대기', reason: notice } : undefined}>
        {recipes.length > 0 && (
          <div className="recipe-grid compact">
            {recipes.map(({ recipeId, name }) => (
              <TouchButton key={recipeId} disabled={!connected} className="recipe-button" selected={selectedId === recipeId}
                onClick={() => onSelect(recipeId)}>
                {name}
              </TouchButton>
            ))}
          </div>
        )}
      </MonitorCardBody>
    </PanelSection>
  )
}
