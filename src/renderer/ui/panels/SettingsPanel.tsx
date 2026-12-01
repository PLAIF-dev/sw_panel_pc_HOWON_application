import { messages } from '../../../shared/ko-KR'
import type { Recipe } from '../connection/panelApi'
import type { ServerProbe } from '../connection/useServerSettings'
import type { ServerConnectionSnapshot } from '../serverConnectionStore'
import { PanelSection } from '../components/PanelSection'
import { TouchButton } from '../components/TouchButton'
import { PanelGrid } from '../layout/PanelGrid'
import { FavoriteSettingsSection } from './FavoriteSettingsSection'

type SettingsPanelProps = {
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  atFavoriteCapacity: boolean
  ip: string
  port: string
  probe: ServerProbe | null
  onIpChange: (value: string) => void
  onPortChange: (value: string) => void
  onRefreshRecipes: () => void
  onApplyFavoriteOrder: (ids: string[]) => void
  onToggleFavorite: (id: string) => void
  onSaveServer: () => void
  onTestConnection: () => void
}

export function SettingsPanel({
  connection, favorites, atFavoriteCapacity, ip, port, probe, onIpChange, onPortChange, onRefreshRecipes, onApplyFavoriteOrder, onToggleFavorite, onSaveServer, onTestConnection,
}: SettingsPanelProps) {
  return (
    <PanelGrid panel="settings" blocks={{
      'favorite-settings': (
        <FavoriteSettingsSection
          key={JSON.stringify(favorites.map(({ recipeId }) => recipeId))}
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
            onChange={(event) => onIpChange(event.currentTarget.value)} />
          <label className="input-label" htmlFor="server-port">{messages.port}</label>
          <input id="server-port" className="server-input" type="text" inputMode="numeric"
            autoComplete="off" value={port} placeholder={messages.portPlaceholder}
            onChange={(event) => onPortChange(event.currentTarget.value)} />
          <TouchButton className="save-connect" variant="primary" onClick={onSaveServer}>{messages.saveAndConnect}</TouchButton>
          <TouchButton className="save-connect" busy={probe?.kind === 'busy'} onClick={onTestConnection}>{messages.testConnection}</TouchButton>
          {probe && <p className={`probe-message ${probe.kind}`} role={probe.kind === 'error' ? 'alert' : 'status'}>{probe.message}</p>}
        </PanelSection>
      ),
    }} />
  )
}
