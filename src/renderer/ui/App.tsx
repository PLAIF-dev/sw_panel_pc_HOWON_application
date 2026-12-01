import { messages } from '../../shared/ko-KR'
import { fieldMapping } from './connection/fieldSignals'
import { useState } from 'react'
import type { PanelTransportFactory } from './connection/panelTransport'
import { isActiveRun } from './connection/recipeCommands'
import { readServerAddress, type ServerAddress } from './connection/serverAddress'
import { usePanelSession } from './connection/usePanelSession'
import { useServerSettings } from './connection/useServerSettings'
import {
  maxFavoriteRecipes, readRecipePreferences, reorderFavorites, resolveRecipePreferences,
  writeRecipePreferences, type RecipePreferences,
} from './recipePreferences'
import { MainLayout } from './layout/MainLayout'
import { gnbItems, type PanelId } from './layout/panelLayoutConfig'
import { initialConnection, useServerConnectionStore } from './serverConnectionStore'
import { MonitorView } from './panels/monitor/MonitorView'
import { ParameterPanel } from './panels/ParameterPanel'
import { SettingsPanel } from './panels/SettingsPanel'
import { StatisticsPanel } from './panels/StatisticsPanel'

export default function App({ transport, storagePrefix = '' }: {
  transport: PanelTransportFactory
  storagePrefix?: string
}) {
  const [tab, setTab] = useState<PanelId>(gnbItems[0].id)
  const [address, setAddress] = useState(() => readServerAddress(storagePrefix))
  const [preferences, setPreferences] = useState(() => readRecipePreferences(storagePrefix, address?.baseUrl))
  const serverSettings = useServerSettings(transport, storagePrefix, applyServerAddress)
  const connection = useServerConnectionStore()
  const connected = connection.state === 'connected'
  const resolved = resolveRecipePreferences(connection.recipes ?? [], preferences)
  const { favorites, selected } = resolved

  const session = usePanelSession(transport, address, selected?.recipeId ?? null)
  const selectedRunning = selected !== null && isActiveRun(connection.runs?.get(selected.recipeId))

  function applyServerAddress(next: ServerAddress) {
    if (address?.baseUrl !== next.baseUrl) setPreferences(readRecipePreferences(storagePrefix, next.baseUrl))
    useServerConnectionStore.setState({ ...initialConnection, state: 'connecting', message: messages.savedAddressConnecting })
    setAddress(next)
  }

  function updatePreferences(next: RecipePreferences) {
    setPreferences(next)
    writeRecipePreferences(storagePrefix, address?.baseUrl, next)
  }

  function applyFavoriteOrder(ids: string[]) {
    const next = reorderFavorites(preferences, resolved, ids)
    if (next) updatePreferences(next)
  }

  function toggleFavorite(id: string) {
    const saved = preferences.favorites
    const next = saved.includes(id) ? saved.filter((favorite) => favorite !== id) : [...saved, id]
    if (next.length <= maxFavoriteRecipes) updatePreferences({ ...preferences, favorites: next })
  }

  return (
    <MainLayout
      navItems={gnbItems}
      activeNavItem={tab}
      connectionState={connection.state}
      proxy={connection.proxy}
      fieldSignals={connection.fieldSignals}
      onNavigate={(next) => {
        setTab(next)
        if (next === 'settings' && tab !== 'settings') void session.refreshRecipes()
      }}
    >
      <div className="page-content">
        {tab === 'monitor' && <MonitorView
          connection={connection}
          favorites={favorites}
          serverKey={address?.baseUrl}
          selectedRecipe={selected}
          onModeChange={(mode) => { void session.changeControlMode(mode) }}
          onCommand={(action, id, speed) => { void session.executeCommand(action, id, speed) }}
          onSelectRecipe={(id) => updatePreferences({ ...preferences, selected: id })}
        />}
        {tab === 'parameters' && <ParameterPanel
          key={JSON.stringify([address?.baseUrl, connected, selected?.recipeId, selectedRunning])}
          connected={connected}
          mapping={transport.fieldMapping ?? fieldMapping}
          canWrite={connection.access === 'active'}
          selectedRecipe={selected}
          readParameters={session.readParameters}
          saveParameters={session.saveParameters}
        />}
        {tab === 'statistics' && <StatisticsPanel connected={connected} selectedRecipe={selected?.name} />}
        {tab === 'settings' && <SettingsPanel
          key={address?.baseUrl}
          connection={connection}
          favorites={favorites}
          atFavoriteCapacity={preferences.favorites.length >= maxFavoriteRecipes}
          ip={serverSettings.ip}
          port={serverSettings.port}
          probe={serverSettings.probe}
          onIpChange={(value) => serverSettings.updateInput('ip', value)}
          onPortChange={(value) => serverSettings.updateInput('port', value)}
          onRefreshRecipes={() => { void session.refreshRecipes() }}
          onApplyFavoriteOrder={applyFavoriteOrder}
          onToggleFavorite={toggleFavorite}
          onSaveServer={serverSettings.save}
          onTestConnection={() => { void serverSettings.testConnection() }}
        />}
      </div>
    </MainLayout>
  )
}
