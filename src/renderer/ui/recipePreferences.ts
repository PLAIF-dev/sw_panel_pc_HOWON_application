import type { Recipe } from './connection/panelApi'

export const maxFavoriteRecipes = 4

export type RecipePreferences = { favorites: string[]; selected: string | null }

function storageKey(storagePrefix: string, baseUrl: string | undefined) {
  return `${storagePrefix}recipe-preferences:${baseUrl ?? ''}`
}

export function readRecipePreferences(storagePrefix: string, baseUrl?: string): RecipePreferences {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey(storagePrefix, baseUrl)) ?? 'null')
    if (Array.isArray(data?.favorites)) {
      const ids = data.favorites.filter((id: unknown): id is string => typeof id === 'string')
      return {
        favorites: [...new Set<string>(ids)].slice(0, maxFavoriteRecipes),
        selected: typeof data.selected === 'string' ? data.selected : null,
      }
    }
  } catch {
    // 저장된 설정을 읽을 수 없으면 즐겨찾기와 선택을 비운다.
  }
  return { favorites: [], selected: null }
}

export function writeRecipePreferences(storagePrefix: string, baseUrl: string | undefined, preferences: RecipePreferences) {
  localStorage.setItem(storageKey(storagePrefix, baseUrl), JSON.stringify(preferences))
}

export function resolveRecipePreferences(recipes: readonly Recipe[], preferences: RecipePreferences) {
  const favorites = preferences.favorites.flatMap((id) => {
    const recipe = recipes.find(({ recipeId }) => recipeId === id)
    return recipe ? [recipe] : []
  })
  const selected = recipes.find(({ recipeId }) => recipeId === preferences.selected) ?? favorites[0] ?? null
  return { favorites, selected }
}

export function reorderFavorites(
  preferences: RecipePreferences,
  resolved: ReturnType<typeof resolveRecipePreferences>,
  orderedIds: string[],
): RecipePreferences | null {
  const visibleIds = new Set(resolved.favorites.map(({ recipeId }) => recipeId))
  if (orderedIds.length !== visibleIds.size || new Set(orderedIds).size !== orderedIds.length ||
    orderedIds.some((id) => !visibleIds.has(id))) return null

  // 현재 목록에 없는 레시피의 저장 위치를 유지한다.
  const order = orderedIds[Symbol.iterator]()
  return {
    favorites: preferences.favorites.map((id) => visibleIds.has(id) ? order.next().value ?? id : id),
    selected: resolved.selected?.recipeId ?? preferences.selected,
  }
}
