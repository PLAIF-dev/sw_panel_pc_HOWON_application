import { usePagination } from '../components/usePagination'
import { messages } from '../../../shared/ko-KR'
import type { Recipe } from '../connection/panelApi'
import type { useServerSettings } from '../connection/useServerSettings'
import type { ServerConnectionSnapshot } from '../serverConnection'
import { PanelSection } from '../components/PanelSection'
import { TouchButton } from '../components/TouchButton'
import { PanelGrid } from '../layout/PanelGrid'
import { FavoriteSettingsSection } from './FavoriteSettingsSection'

type SettingsPanelProps = {
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  atFavoriteCapacity: boolean
  serverSettings: ReturnType<typeof useServerSettings>
  onRefreshRecipes: () => void
  onApplyFavoriteOrder: (ids: string[]) => void
  onToggleFavorite: (id: string) => void
}

export function SettingsPanel({
  connection, favorites, atFavoriteCapacity, serverSettings, onRefreshRecipes, onApplyFavoriteOrder, onToggleFavorite,
}: SettingsPanelProps) {
  const pagination = usePagination(connection.recipes?.length, 9)
  const { ip, port, probe, updateInput, save, testConnection } = serverSettings

  return (
    <PanelGrid panel="settings" blocks={{
      'favorite-settings': (
        <FavoriteSettingsSection
          key={JSON.stringify(favorites.map(({ recipeId }) => recipeId))}
          pagination={pagination}
          connection={connection}
          favorites={favorites}
          atCapacity={atFavoriteCapacity}
          onRefreshRecipes={onRefreshRecipes}
          onApplyOrder={onApplyFavoriteOrder}
          onToggleFavorite={onToggleFavorite}
        />
      ),
      'server-settings': (
        <PanelSection as="aside" className="server-settings" title={messages.serverConnection}>
          <label className="input-label" htmlFor="server-ip">{messages.serverIp}</label>
          <input id="server-ip" className="server-input" type="text" inputMode="text"
            autoComplete="off" spellCheck={false} value={ip} placeholder={messages.ipPlaceholder}
            onChange={(event) => updateInput('ip', event.currentTarget.value)} />
          <label className="input-label" htmlFor="server-port">{messages.port}</label>
          <input id="server-port" className="server-input" type="text" inputMode="numeric"
            autoComplete="off" value={port} placeholder={messages.portPlaceholder}
            onChange={(event) => updateInput('port', event.currentTarget.value)} />
          <TouchButton className="save-connect" variant="primary" onClick={save}>{messages.saveAndConnect}</TouchButton>
          <TouchButton className="save-connect test-connection" busy={probe?.kind === 'busy'} onClick={() => { void testConnection() }}>{messages.testConnection}</TouchButton>
          {probe && <p className={`probe-message ${probe.kind}`} role={probe.kind === 'error' ? 'alert' : 'status'}>{probe.message}</p>}
        </PanelSection>
      ),
    }} />
  )
}
