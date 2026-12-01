import { messages } from '../../shared/ko-KR'
import { fieldMapping } from './connection/fieldSignals'
import { useEffect, useRef, useState } from 'react'
import { connectionError, formatServerVersion } from './connection/panelApi'
import type { PanelTransportFactory } from './connection/panelTransport'
import { isActiveRun } from './connection/recipeCommands'
import { parseServerAddress, readServerAddress } from './connection/serverAddress'
import { usePanelSession } from './connection/usePanelSession'
import { MainLayout } from './layout/MainLayout'
import { gnbItems, type PanelId } from './layout/panelLayoutConfig'
import { initialConnection, useServerConnectionStore } from './serverConnectionStore'
import { MonitorView } from './panels/monitor/MonitorView'
import { ParameterPanel } from './panels/ParameterPanel'
import { SettingsPanel } from './panels/SettingsPanel'
import { StatisticsPanel } from './panels/StatisticsPanel'

type RecipePreferences = { favorites: string[]; selected: string | null }

function preferencesKey(baseUrl: string | undefined, storagePrefix: string) {
  return `${storagePrefix}recipe-preferences:${baseUrl ?? ''}`
}

function readPreferences(baseUrl: string | undefined, storagePrefix: string): RecipePreferences {
  try {
    const data = JSON.parse(localStorage.getItem(preferencesKey(baseUrl, storagePrefix)) ?? 'null')
    if (data && Array.isArray(data.favorites)) {
      return {
        favorites: [...new Set<string>(data.favorites.filter((id: unknown) => typeof id === 'string'))].slice(0, 4),
        selected: typeof data.selected === 'string' ? data.selected : null,
      }
    }
  } catch {
    // Invalid saved preferences fall back to an empty selection.
  }
  return { favorites: [], selected: null }
}

export default function App({ transport, storagePrefix = '' }: {
  transport: PanelTransportFactory
  storagePrefix?: string
}) {
  const ipKey = `${storagePrefix}server-ip`
  const portKey = `${storagePrefix}server-port`
  const [tab, setTab] = useState<PanelId>(gnbItems[0].id)
  const [address, setAddress] = useState(() => readServerAddress(storagePrefix))
  const [ip, setIp] = useState(() => localStorage.getItem(ipKey) ?? '127.0.0.1')
  const [port, setPort] = useState(() => localStorage.getItem(portKey) ?? '3001')
  const [preferences, setPreferences] = useState(() => readPreferences(address?.baseUrl, storagePrefix))
  const [probe, setProbe] = useState<{ kind: 'busy' | 'success' | 'error'; message: string } | null>(null)
  const probeAbort = useRef<AbortController | null>(null)
  const connection = useServerConnectionStore()
  const connected = connection.state === 'connected'
  const recipes = connection.recipes ?? []
  const favorites = preferences.favorites.flatMap((id) => {
    const recipe = recipes.find(({ recipeId }) => recipeId === id)
    return recipe ? [recipe] : []
  })
  const selected = recipes.find(({ recipeId }) => recipeId === preferences.selected) ?? favorites[0] ?? null

  const session = usePanelSession(transport, address, selected?.recipeId ?? null)
  const selectedRunning = selected !== null && isActiveRun(connection.runs?.get(selected.recipeId))
  useEffect(() => () => probeAbort.current?.abort(), [])

  function updatePreferences(next: RecipePreferences) {
    setPreferences(next)
    localStorage.setItem(preferencesKey(address?.baseUrl, storagePrefix), JSON.stringify(next))
  }

  function applyFavoriteOrder(ids: string[]) {
    const visibleIds = new Set(favorites.map(({ recipeId }) => recipeId))
    if (ids.length !== visibleIds.size || new Set(ids).size !== ids.length || ids.some((id) => !visibleIds.has(id))) return

    // Reorder the visible slots while retaining saved IDs that the server currently omits.
    const order = ids[Symbol.iterator]()
    updatePreferences({
      favorites: preferences.favorites.map((id) => visibleIds.has(id) ? order.next().value ?? id : id),
      selected: selected?.recipeId ?? preferences.selected,
    })
  }

  function clearProbe() {
    probeAbort.current?.abort()
    setProbe(null)
  }

  function saveServer() {
    const next = parseServerAddress(ip, port)
    if (!next) {
      setProbe({ kind: 'error', message: messages.invalidServerAddress })
      return
    }
    clearProbe()
    localStorage.setItem(ipKey, next.ip)
    localStorage.setItem(portKey, next.port)
    setPort(next.port)
    if (address?.baseUrl !== next.baseUrl) setPreferences(readPreferences(next.baseUrl, storagePrefix))
    useServerConnectionStore.setState({ ...initialConnection, state: 'connecting', message: messages.savedAddressConnecting })
    setAddress(next)
  }

  async function testConnection() {
    clearProbe()
    const target = parseServerAddress(ip, port)
    if (!target) {
      setProbe({ kind: 'error', message: messages.invalidServerAddress })
      return
    }
    const controller = new AbortController()
    probeAbort.current = controller
    const label = `${target.ip}:${target.port}`
    setProbe({ kind: 'busy', message: messages.checkingAddress(label) })
    try {
      const version = await transport.createApi(target.baseUrl, controller.signal).version()
      if (!controller.signal.aborted) setProbe({ kind: 'success', message: messages.addressConnected(label, formatServerVersion(version)) })
    } catch (error) {
      if (!controller.signal.aborted) setProbe({ kind: 'error', message: `${label} · ${connectionError(error)}` })
    }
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
          atFavoriteCapacity={preferences.favorites.length >= 4}
          ip={ip}
          port={port}
          probe={probe}
          onIpChange={(value) => { setIp(value); clearProbe() }}
          onPortChange={(value) => { setPort(value); clearProbe() }}
          onRefreshRecipes={() => { void session.refreshRecipes() }}
          onApplyFavoriteOrder={applyFavoriteOrder}
          onToggleFavorite={(id) => {
            const ids = preferences.favorites
            const next = ids.includes(id) ? ids.filter((favorite) => favorite !== id) : [...ids, id]
            if (next.length <= 4) updatePreferences({ ...preferences, favorites: next })
          }}
          onSaveServer={saveServer}
          onTestConnection={() => { void testConnection() }}
        />}
      </div>
    </MainLayout>
  )
}
