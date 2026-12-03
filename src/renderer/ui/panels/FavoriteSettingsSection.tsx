import { messages } from '../../../shared/ko-KR'
import { PageControls } from '../components/PageControls'
import type { usePagination } from '../components/usePagination'
import { useState } from 'react'
import { maxFavoriteRecipes } from '../recipePreferences'
import type { Recipe } from '../connection/panelApi'
import type { ServerConnectionSnapshot } from '../serverConnection'
import { FavoriteCountBadge, FavoriteSlotNumber } from '../components/FavoriteRecipeIndicators'
import { PanelCard, PanelSection } from '../components/PanelSection'
import { TouchButton } from '../components/TouchButton'

type FavoriteSettingsSectionProps = {
  pagination: ReturnType<typeof usePagination>
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  atCapacity: boolean
  onRefreshRecipes: () => void
  onApplyOrder: (ids: string[]) => void
  onToggleFavorite: (id: string) => void
}

export function FavoriteSettingsSection({
  pagination, connection, favorites, atCapacity, onRefreshRecipes, onApplyOrder, onToggleFavorite,
}: FavoriteSettingsSectionProps) {
  const [draft, setDraft] = useState<string[] | null>(null)
  const recipes = connection.recipes ?? []
  const online = connection.state === 'connected'
  const savedIds = favorites.map(({ recipeId }) => recipeId)
  const order = draft ?? savedIds
  const changed = draft !== null && draft.some((id, index) => id !== savedIds[index])

  function move(id: string, direction: -1 | 1) {
    setDraft((current) => {
      if (current === null) return current
      const index = current.indexOf(id)
      const target = index + direction
      if (index < 0 || target < 0 || target >= current.length) return current
      const next = [...current]
      next.splice(index, 1)
      next.splice(target, 0, id)
      return next
    })
  }

  function applyOrder() {
    if (!draft || !changed || !online) return
    onApplyOrder(draft)
    setDraft(null)
  }

  return (
    <PanelSection
      className="favorites-settings"
      title={messages.favorites}
      titleLevel={1}
      titleAccessory={<FavoriteCountBadge count={favorites.length} />}
      detail={(
        <div className="favorite-order-actions">
          {draft ? (
            <>
              <TouchButton className="favorite-order-decision" onClick={() => setDraft(null)}>{messages.cancel}</TouchButton>
              <TouchButton className="favorite-order-decision" variant="primary" disabled={!online || !changed} onClick={applyOrder}>{messages.apply}</TouchButton>
            </>
          ) : favorites.length >= 2 && (
            <TouchButton disabled={!online} onClick={() => setDraft(savedIds)}>{messages.reorder}</TouchButton>
          )}
        </div>
      )}
      description={draft
        ? messages.reorderInstructions
        : messages.favoriteLimitHint}
    >
      <div className="favorite-slots">
        {Array.from({ length: maxFavoriteRecipes }, (_, index) => {
          const recipe = favorites.find(({ recipeId }) => recipeId === order[index])
          return recipe ? (
            <PanelCard className="favorite-slot filled" key={recipe.recipeId}>
              <b className="favorite-setting-title"><FavoriteSlotNumber index={index} />{recipe.name}</b>
              {draft ? (
                <div className="favorite-move-actions" role="group" aria-label={messages.moveRecipe(recipe.name)}>
                  <TouchButton disabled={index === 0} aria-label={messages.moveRecipeForward(recipe.name)}
                    onClick={() => move(recipe.recipeId, -1)}>{messages.forward}</TouchButton>
                  <TouchButton disabled={index === order.length - 1} aria-label={messages.moveRecipeBack(recipe.name)}
                    onClick={() => move(recipe.recipeId, 1)}>{messages.back}</TouchButton>
                </div>
              ) : (
                <button type="button" className="remove-button" disabled={!online} onClick={() => onToggleFavorite(recipe.recipeId)}
                  aria-label={messages.removeRecipe(recipe.name)}>{messages.remove}</button>
              )}
            </PanelCard>
          ) : (
            <PanelCard className="favorite-slot empty" key={`empty-${index}`}>
              <FavoriteSlotNumber index={index} />{messages.emptySlot}
            </PanelCard>
          )
        })}
      </div>
      <div className="section-subhead">
        <div>
          <h2>{messages.registeredRecipes}</h2>
          <span>{draft ? messages.addAfterReorder : messages.addFavoriteHint}</span>
        </div>
        <TouchButton disabled={!online} onClick={onRefreshRecipes}>{messages.refreshCatalog}</TouchButton>
      </div>
      {!online && <p className="empty-note">{messages.connectToLoadRecipes}</p>}
      {online && connection.recipesError && <p className="empty-note" role="alert">{connection.recipesError}</p>}
      {online && !connection.recipes && !connection.recipesError && <p className="empty-note" role="status">{messages.loadingRecipes}</p>}
      {connection.recipes?.length === 0 && <p className="empty-note">{messages.emptyCatalog}</p>}
      <div className="recipe-grid all-recipes">
        {recipes.slice(pagination.offset, pagination.end).map(({ recipeId, name }) => {
          const favorite = favorites.some((recipe) => recipe.recipeId === recipeId)
          return <TouchButton
            key={recipeId}
            className={`recipe-button ${favorite ? 'in-favorites' : ''}`}
            selected={favorite}
            disabled={!online || draft !== null || favorite || atCapacity}
            onClick={() => onToggleFavorite(recipeId)}
          >{name}<span>{favorite ? messages.registered : '＋'}</span></TouchButton>
        })}
      </div>
      {connection.recipes && <PageControls {...pagination} onChange={pagination.setPage} />}
    </PanelSection>
  )
}
