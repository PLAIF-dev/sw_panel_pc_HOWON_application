import { LoaderCircle } from 'lucide-react'
import { validIp, validPort } from '../connection/serverAddress'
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
  const { ip, port, probe, showInputErrors, updateInput, save, testConnection } = serverSettings

  const ipError = showInputErrors && !validIp(ip)
  const portError = showInputErrors && !validPort(port)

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
          <input aria-invalid={ipError || undefined} aria-describedby={ipError ? 'ip-error' : undefined}
            id="server-ip" className="server-input" type="text" inputMode="text"
            autoComplete="off" spellCheck={false} value={ip} placeholder={messages.ipPlaceholder}
            onChange={(event) => updateInput('ip', event.currentTarget.value)} />
          {ipError && <small id="ip-error" role="alert">{messages.invalidIp}</small>}
          <label className="input-label" htmlFor="server-port">{messages.port}</label>
          <input aria-invalid={portError || undefined} aria-describedby={portError ? 'port-error' : undefined}
            id="server-port" className="server-input" type="text" inputMode="numeric"
            autoComplete="off" value={port} placeholder={messages.portPlaceholder}
            onChange={(event) => updateInput('port', event.currentTarget.value)} />
          {portError && <small id="port-error" role="alert">{messages.invalidPort}</small>}
          <TouchButton className="save-connect" variant="primary" onClick={save}>{messages.saveAndConnect}</TouchButton>
          <TouchButton className="save-connect probe-button" data-state={probe?.kind}
            aria-description={probe?.message} busy={probe?.kind === 'busy'} onClick={() => { void testConnection() }}>
            {messages.testConnection}
            <span className="probe-indicator" aria-live="polite">
              {probe?.kind === 'busy' && <LoaderCircle className="probe-spinner" size={22} aria-hidden="true" />}
              {probe?.kind === 'success' && messages.probeSuccess}
              {probe?.kind === 'error' && messages.probeFailure}
            </span>
          </TouchButton>
        </PanelSection>
      ),
    }} />
  )
}
