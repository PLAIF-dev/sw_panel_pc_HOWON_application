import { messages } from '../../../shared/ko-KR'
import { maxFavoriteRecipes } from '../recipePreferences'

export function FavoriteCountBadge({ count }: { count: number }) {
  return <span className="counter-badge">{messages.favoriteCount(count, maxFavoriteRecipes)}</span>
}

export function FavoriteSlotNumber({ index, as: Element = 'span' }: {
  index: number
  as?: 'span' | 'b'
}) {
  return <Element className="favorite-number">{index + 1}</Element>
}
