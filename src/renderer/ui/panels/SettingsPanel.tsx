import { robotProxyStatusLabels } from '../robotProxyStatus'
import type { Recipe } from '../connection/panelApi'
import type { ServerConnectionSnapshot } from '../serverConnectionStore'
import { PanelInput } from '../components/PanelInput'
import { PanelCard, PanelSection } from '../components/PanelSection'
import { TouchButton } from '../components/TouchButton'
import { PanelGrid } from '../layout/PanelGrid'

type SettingsPanelProps = {
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  ip: string
  port: string
  probe: { kind: 'busy' | 'success' | 'error'; message: string } | null
  keyboard: 'ip' | 'port' | null
  onRefreshRecipes: () => void
  onToggleFavorite: (id: string) => void
  onOpenKeyboard: (target: 'ip' | 'port') => void
  onSaveServer: () => void
  onTestConnection: () => void
}

export function SettingsPanel({
  connection, favorites, ip, port, probe, keyboard, onRefreshRecipes, onToggleFavorite, onOpenKeyboard, onSaveServer, onTestConnection,
}: SettingsPanelProps) {
  const recipes = connection.recipes ?? []
  const online = connection.state === 'connected'

  return (
    <PanelGrid panel="settings" blocks={{
      'favorite-settings': (
        <PanelSection
          className="favorites-settings"
          title="즐겨찾기 레시피"
          titleLevel={1}
          detail={<span className="counter-badge">{favorites.length} / 4</span>}
          description="모니터 화면에 표시할 레시피를 최대 4개까지 등록할 수 있습니다."
        >
          <div className="favorite-slots">
            {Array.from({ length: 4 }, (_, index) => {
              const recipe = favorites[index]
              return recipe ? (
                <PanelCard className="favorite-slot filled" key={recipe.recipeId}>
                  <b>{recipe.name}</b>
                  <button type="button" className="remove-button" onClick={() => onToggleFavorite(recipe.recipeId)} aria-label={`${recipe.name} 빼기`}>빼기</button>
                </PanelCard>
              ) : <PanelCard className="favorite-slot empty" key={`empty-${index}`}>비어 있음</PanelCard>
            })}
          </div>
          <div className="section-subhead">
            <div><h2>등록된 레시피</h2><span>눌러서 즐겨찾기에 추가</span></div>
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
                disabled={!online || favorite || favorites.length >= 4}
                onClick={() => onToggleFavorite(recipeId)}
              >{name}<span>{favorite ? '등록됨' : '＋'}</span></TouchButton>
            })}
          </div>
        </PanelSection>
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
