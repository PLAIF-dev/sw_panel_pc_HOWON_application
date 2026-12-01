import { messages } from '../../../../../../shared/ko-KR'
import { maxFavoriteRecipes } from '../../../../recipePreferences'
import { PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'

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
      overlay={unavailable ? notice : undefined} detail={<span className="counter-badge">{messages.favoriteCount(recipes.length, maxFavoriteRecipes)}</span>}>
      <div className="recipe-grid compact">
        {Array.from({ length: maxFavoriteRecipes }, (_, slot) => {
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
    </PanelSection>
  )
}
