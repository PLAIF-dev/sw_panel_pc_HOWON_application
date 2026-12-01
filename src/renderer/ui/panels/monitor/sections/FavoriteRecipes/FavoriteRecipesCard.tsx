import { messages } from '../../../../../../shared/ko-KR'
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
    <PanelSection className="favorites-panel" title={messages.favorites}
      detail={<span className="counter-badge">{messages.favoriteCount(recipes.length, 4)}</span>}>
      <MonitorCardBody overlay={unavailable ? { title: notice, reason: '' } : undefined}>
        <div className="recipe-grid compact">
        {Array.from({ length: 4 }, (_, slot) => {
          const recipe = recipes[slot]
          return (
            <TouchButton key={slot} disabled={!connected || !recipe} className="recipe-button"
              selected={recipe !== undefined && selectedId === recipe.recipeId}
              onClick={() => { if (recipe) onSelect(recipe.recipeId) }}>
              <b className="favorite-number">{slot + 1}</b>
              <span className="favorite-name">{recipe?.name ?? messages.emptySlot}</span>
            </TouchButton>
          )
        })}
        </div>
      </MonitorCardBody>
    </PanelSection>
  )
}
