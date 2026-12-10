import { useEffect, useState } from 'react'
import { messages } from '../../shared/ko-KR'
import { fieldMapping } from './connection/fieldSignals'
import { sampleAlarmMasks } from './connection/sampleAlarmMasks'
import { isActiveRun } from './connection/recipeCommands'
import type { PanelTransportFactory } from './connection/panelTransport'
import { readServerAddress, type ServerAddress } from './connection/serverAddress'
import { usePanelSession } from './connection/usePanelSession'
import { useServerSettings } from './connection/useServerSettings'
import {
  maxFavoriteRecipes, readRecipePreferences, reorderFavorites, resolveRecipePreferences,
  writeRecipePreferences,
} from './recipePreferences'
import { MainLayout, type MainTabItem } from './layout/MainLayout'
import type { PanelId } from './layout/panelLayoutConfig'
import { MonitorView } from './panels/monitor/MonitorView'
import { ParameterPanel } from './panels/ParameterPanel'
import { SettingsPanel } from './panels/SettingsPanel'
import { StatisticsPanel } from './panels/StatisticsPanel'

export default function App({ transport, storagePrefix = '' }: {
  transport: PanelTransportFactory
  storagePrefix?: string
}) {
  const [testAlarms, setTestAlarms] = useState({ robot: 0, carriage: 0 })
  const [activeTab, setActiveTab] = useState<PanelId>('monitor')
  const [address, setAddress] = useState(() => readServerAddress(storagePrefix))
  const [preferences, setPreferences] = useState(() => readRecipePreferences(storagePrefix, address?.baseUrl))
  const serverSettings = useServerSettings(transport, storagePrefix, applyServerAddress)
  const { connection, actions: session } = usePanelSession(transport, address)
  const connected = connection.state === 'connected'
  const resolved = resolveRecipePreferences(connection.recipes ?? [], preferences)
  const { favorites, selected } = resolved

  const selectedId = selected?.recipeId ?? null
  if (connected && connection.recipes !== null && !connection.recipesError &&
    (favorites.length !== preferences.favorites.length || selectedId !== preferences.selected)) {
    setPreferences({ favorites: favorites.map(({ recipeId }) => recipeId), selected: selectedId })
  }

  const baseUrl = address?.baseUrl
  useEffect(() => {
    writeRecipePreferences(storagePrefix, baseUrl, preferences)
  }, [storagePrefix, baseUrl, preferences])

  const parameterScope = selectedId && connection.runs
    ? isActiveRun(connection.runs.get(selectedId)) ? 'runtime' : 'idle'
    : null
  useEffect(() => {
    session.selectRecipe(selectedId)
  }, [address, selectedId, session, transport])

  function applyServerAddress(next: ServerAddress) {
    if (address?.baseUrl !== next.baseUrl) {
      setPreferences(readRecipePreferences(storagePrefix, next.baseUrl))
      if (import.meta.env.DEV) setTestAlarms({ robot: 0, carriage: 0 })
    }
    setAddress(next)
  }

  function applyFavoriteOrder(ids: string[]) {
    const next = reorderFavorites(preferences, resolved, ids)
    if (next) setPreferences(next)
  }

  function toggleFavorite(id: string) {
    const saved = preferences.favorites
    const removing = saved.includes(id)
    const next = removing ? saved.filter((favorite) => favorite !== id) : [...saved, id]
    if (next.length > maxFavoriteRecipes) return
    setPreferences({
      favorites: next,
      selected: removing && preferences.selected === id ? null : preferences.selected,
    })
  }

  function refreshRecipes() {
    void session.refreshRecipes()
  }

  function changeTab(next: PanelId) {
    if (next === activeTab) return
    setActiveTab(next)
    if (next === 'settings') refreshRecipes()
  }

  const items: MainTabItem[] = [
    {
      id: 'monitor',
      label: messages.monitorTab,
      content: (
        <MonitorView
          readSummary={session.readProductionSummary}
          connection={connection}
          favorites={favorites}
          serverKey={address?.baseUrl}
          selectedRecipe={selected}
          onSetControlManagerEnabled={(enabled) => { void session.setControlManagerEnabled(enabled) }}
          onToggleHandGuide={() => { void session.toggleHandGuide() }}
          onSetMagnet={(arm, enabled) => { void session.setMagnet(arm, enabled) }}
          onModeChange={(mode) => { void session.changeControlMode(mode) }}
          onApplySpeed={session.applySpeed}
          onCommand={(action, id, resumeSpeed) => { void session.executeCommand(action, id, resumeSpeed) }}
          onSelectRecipe={(id) => setPreferences({ ...preferences, selected: id })}
        />
      ),
    },
    {
      id: 'parameters',
      label: messages.parametersTab,
      content: (
        <ParameterPanel
          key={JSON.stringify([address?.baseUrl, connected, selectedId, parameterScope])}
          connected={connected}
          mapping={transport.fieldMapping ?? fieldMapping}
          scope={parameterScope}
          runtimeSubscribed={selectedId !== null && connection.subscribedRecipes.has(selectedId)}
          runtimeParameterUpdates={connection.runtimeParameterUpdates}
          canWrite={connection.access === 'active'}
          selectedRecipe={selected}
          readParameters={session.readParameters}
          saveParameters={session.saveParameters}
        />
      ),
    },
    {
      id: 'statistics',
      label: messages.statisticsTab,
      content: <StatisticsPanel key={JSON.stringify([address?.baseUrl, selectedId, connected])}
        connected={connected} recipe={selected} read={session.readDailyStatistics} readRecent={session.readRecentWork} />,
    },
    {
      id: 'settings',
      label: messages.settingsTab,
      content: (
        <SettingsPanel
          key={address?.baseUrl}
          connection={connection}
          favorites={favorites}
          atFavoriteCapacity={preferences.favorites.length >= maxFavoriteRecipes}
          serverSettings={serverSettings}
          alarmTest={import.meta.env.DEV ? {
            robot: Boolean(testAlarms.robot),
            carriage: Boolean(testAlarms.carriage),
            setBoth: (active) => setTestAlarms(active ? sampleAlarmMasks : { robot: 0, carriage: 0 }),
            toggle: (source) => setTestAlarms((previous) => ({ ...previous, [source]: previous[source] ? 0 : sampleAlarmMasks[source] })),
          } : undefined}
          onRefreshRecipes={refreshRecipes}
          onApplyFavoriteOrder={applyFavoriteOrder}
          onToggleFavorite={toggleFavorite}
        />
      ),
    },
  ]

  return (
    <MainLayout
      key={baseUrl}
      items={items}
      activeTab={activeTab}
      onTabChange={changeTab}
      connectionState={connection.state}
      proxy={connection.proxy}
      robotConnection={connection.robotControl.connection}
      fieldSignals={connection.fieldSignals}
      runStartError={connection.runStartError}
      onDismissRunStartError={session.dismissRunStartError}
      testAlarms={import.meta.env.DEV ? testAlarms : undefined}
    />
  )
}
