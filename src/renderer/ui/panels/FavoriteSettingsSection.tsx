import { useState } from 'react'
import type { Recipe } from '../connection/panelApi'
import type { ServerConnectionSnapshot } from '../serverConnectionStore'
import { PanelCard, PanelSection } from '../components/PanelSection'
import { TouchButton } from '../components/TouchButton'

type FavoriteSettingsSectionProps = {
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  onRefreshRecipes: () => void
  onApplyOrder: (ids: string[]) => void
  onToggleFavorite: (id: string) => void
}

export function FavoriteSettingsSection({
  connection, favorites, onRefreshRecipes, onApplyOrder, onToggleFavorite,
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
      title="즐겨찾기 레시피"
      titleLevel={1}
      titleAccessory={<span className="counter-badge">{favorites.length} / 4</span>}
      detail={(
        <div className="favorite-order-actions">
          {draft ? (
            <>
              <TouchButton className="favorite-order-decision" onClick={() => setDraft(null)}>취소</TouchButton>
              <TouchButton className="favorite-order-decision" variant="primary" disabled={!online || !changed} onClick={applyOrder}>적용</TouchButton>
            </>
          ) : favorites.length >= 2 && (
            <TouchButton disabled={!online} onClick={() => setDraft(savedIds)}>순서 변경</TouchButton>
          )}
        </div>
      )}
      description={draft
        ? '앞으로·뒤로 버튼으로 한 칸씩 옮기고, 적용을 눌러 모니터에 반영하세요.'
        : '모니터 화면에 표시할 레시피를 최대 4개까지 등록할 수 있습니다.'}
    >
      <div className="favorite-slots">
        {Array.from({ length: 4 }, (_, index) => {
          const recipe = favorites.find(({ recipeId }) => recipeId === order[index])
          return recipe ? (
            <PanelCard className="favorite-slot filled" key={recipe.recipeId}>
              <b>{recipe.name}</b>
              {draft ? (
                <div className="favorite-move-actions" role="group" aria-label={`${recipe.name} 이동`}>
                  <TouchButton disabled={index === 0} aria-label={`${recipe.name} 앞으로`}
                    onClick={() => move(recipe.recipeId, -1)}>← 앞으로</TouchButton>
                  <TouchButton disabled={index === order.length - 1} aria-label={`${recipe.name} 뒤로`}
                    onClick={() => move(recipe.recipeId, 1)}>뒤로 →</TouchButton>
                </div>
              ) : (
                <button type="button" className="remove-button" onClick={() => onToggleFavorite(recipe.recipeId)}
                  aria-label={`${recipe.name} 빼기`}>빼기</button>
              )}
            </PanelCard>
          ) : <PanelCard className="favorite-slot empty" key={`empty-${index}`}>비어 있음</PanelCard>
        })}
      </div>
      <div className="section-subhead">
        <div>
          <h2>등록된 레시피</h2>
          <span>{draft ? '순서 변경이 끝나면 추가할 수 있습니다.' : '눌러서 즐겨찾기에 추가'}</span>
        </div>
        <TouchButton disabled={!online} onClick={onRefreshRecipes}>목록 새로고침</TouchButton>
      </div>
      {!online && <p className="empty-note">서버 연결 후 레시피를 조회할 수 있습니다.</p>}
      {online && connection.recipesError && <p className="empty-note" role="alert">{connection.recipesError}</p>}
      {online && !connection.recipes && !connection.recipesError && <p className="empty-note" role="status">레시피 조회 중…</p>}
      {connection.recipes?.length === 0 && <p className="empty-note">등록된 레시피가 없습니다.</p>}
      <div className="recipe-grid all-recipes">
        {recipes.map(({ recipeId, name }) => {
          const favorite = favorites.some((recipe) => recipe.recipeId === recipeId)
          return <TouchButton
            key={recipeId}
            className={`recipe-button ${favorite ? 'in-favorites' : ''}`}
            selected={favorite}
            disabled={!online || draft !== null || favorite || favorites.length >= 4}
            onClick={() => onToggleFavorite(recipeId)}
          >{name}<span>{favorite ? '등록됨' : '＋'}</span></TouchButton>
        })}
      </div>
    </PanelSection>
  )
}
