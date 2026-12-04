import { useEffect, useRef, useState } from 'react'
import { messages } from '../../../shared/ko-KR'
import { connectionError, formatServerVersion } from './panelApi'
import type { PanelTransportFactory } from './panelTransport'
import { parseServerAddress, readServerInputs, writeServerAddress, type ServerAddress } from './serverAddress'

export type ServerProbe = { kind: 'busy' | 'success' | 'error'; message: string }

export function useServerSettings(
  transport: PanelTransportFactory,
  storagePrefix: string,
  onSave: (address: ServerAddress) => void,
) {
  const [draft, setDraft] = useState(() => readServerInputs(storagePrefix))
  const [probe, setProbe] = useState<ServerProbe | null>(null)
  const [showInputErrors, setShowInputErrors] = useState(false)
  const probeAbort = useRef<AbortController | null>(null)
  useEffect(() => () => probeAbort.current?.abort(), [])

  function clearProbe() {
    probeAbort.current?.abort()
    probeAbort.current = null
    setProbe(null)
  }

  function updateInput(field: keyof typeof draft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }))
    clearProbe()
  }

  function save() {
    const address = parseServerAddress(draft.ip, draft.port)
    setShowInputErrors(!address)
    if (!address) return

    clearProbe()
    writeServerAddress(storagePrefix, address)
    setDraft({ ip: address.ip, port: address.port })
    onSave(address)
  }

  async function testConnection() {
    clearProbe()
    const address = parseServerAddress(draft.ip, draft.port)
    if (!address) {
      setProbe({ kind: 'error', message: messages.invalidServerAddress })
      return
    }

    const controller = new AbortController()
    probeAbort.current = controller
    const label = `${address.ip}:${address.port}`
    setProbe({ kind: 'busy', message: messages.checkingAddress(label) })
    try {
      const version = await transport.createApi(address.baseUrl, controller.signal).version()
      if (!controller.signal.aborted) {
        setProbe({ kind: 'success', message: messages.addressConnected(label, formatServerVersion(version)) })
      }
    } catch (error) {
      if (!controller.signal.aborted) setProbe({ kind: 'error', message: `${label} · ${connectionError(error)}` })
    }
  }

  return { ...draft, probe, showInputErrors, updateInput, save, testConnection }
}
