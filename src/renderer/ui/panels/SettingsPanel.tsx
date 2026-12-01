import { robotProxyStatusLabels } from '../robotProxyStatus'
import type { Recipe } from '../connection/panelApi'
import type { ServerConnectionSnapshot } from '../serverConnectionStore'
import { PanelInput } from '../components/PanelInput'
import { PanelCard, PanelSection } from '../components/PanelSection'
import { TouchButton } from '../components/TouchButton'
import { PanelGrid } from '../layout/PanelGrid'
import { FavoriteSettingsSection } from './FavoriteSettingsSection'

type SettingsPanelProps = {
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  ip: string
  port: string
  probe: { kind: 'busy' | 'success' | 'error'; message: string } | null
  keyboard: 'ip' | 'port' | null
  onRefreshRecipes: () => void
  onApplyFavoriteOrder: (ids: string[]) => void
  onToggleFavorite: (id: string) => void
  onOpenKeyboard: (target: 'ip' | 'port') => void
  onSaveServer: () => void
  onTestConnection: () => void
}

export function SettingsPanel({
  connection, favorites, ip, port, probe, keyboard, onRefreshRecipes, onApplyFavoriteOrder, onToggleFavorite, onOpenKeyboard, onSaveServer, onTestConnection,
}: SettingsPanelProps) {
  return (
    <PanelGrid panel="settings" blocks={{
      'favorite-settings': (
        <FavoriteSettingsSection
          key={JSON.stringify(favorites.map(({ recipeId }) => recipeId))}
          connection={connection}
          favorites={favorites}
          onRefreshRecipes={onRefreshRecipes}
          onApplyOrder={onApplyFavoriteOrder}
          onToggleFavorite={onToggleFavorite}
        />
      ),
      'server-settings': (
        <PanelSection as="aside" className="server-settings" title="서버 연결">
          <PanelCard className={`server-status-card connection-${connection.state}`}>
            <i className="status-dot" />
            <div><b>API 서버</b><small>{connection.message}</small></div>
          </PanelCard>
          <label className="input-label" htmlFor="server-ip">서버 IP 주소</label>
          <PanelInput id="server-ip" label="서버 IP 주소" value={ip} placeholder="예: 192.168.0.10" expanded={keyboard === 'ip'} onEdit={() => onOpenKeyboard('ip')} />
          <label className="input-label" htmlFor="server-port">포트</label>
          <PanelInput id="server-port" label="서버 포트" value={port} placeholder="예: 3001" expanded={keyboard === 'port'} onEdit={() => onOpenKeyboard('port')} />
          <TouchButton className="save-connect" variant="primary" onClick={onSaveServer}>저장하고 연결</TouchButton>
          <TouchButton className="save-connect" busy={probe?.kind === 'busy'} onClick={onTestConnection}>API 연결 테스트</TouchButton>
          {probe && <p className={`probe-message ${probe.kind}`} role={probe.kind === 'error' ? 'alert' : 'status'}>{probe.message}</p>}
          <div className="api-notice"><span>Run Hub</span><b>{connection.hubMessage}</b></div>
          <div className="api-notice"><span>로봇 프록시</span><b role="status">{robotProxyStatusLabels[connection.proxy]}</b></div>
        </PanelSection>
      ),
    }} />
  )
}
