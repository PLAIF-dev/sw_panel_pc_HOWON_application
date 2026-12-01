import { messages } from '../../../shared/ko-KR'
export type PanelId = 'monitor' | 'parameters' | 'statistics' | 'settings'

export type PanelBlockId =
  | 'monitor-controls'
  | 'monitor-production'
  | 'parameter-editor'
  | 'parameter-keypad'
  | 'statistics-table'
  | 'favorite-settings'
  | 'server-settings'

export type PanelBlockPlacement = {
  id: PanelBlockId
  area: string
}

export type PanelLayoutDefinition = {
  columns: string
  rows: string
  areas: string[]
  blocks: PanelBlockPlacement[]
}

export const gnbItems: { id: PanelId; label: string }[] = [
  { id: 'monitor', label: messages.monitorTab },
  { id: 'parameters', label: messages.parametersTab },
  { id: 'statistics', label: messages.statisticsTab },
  { id: 'settings', label: messages.settingsTab },
]

export const panelLayouts: Record<PanelId, PanelLayoutDefinition> = {
  monitor: {
    columns: 'minmax(600px, 0.86fr) minmax(720px, 1.14fr)',
    rows: 'minmax(0, 1fr)',
    areas: ['controls production'],
    blocks: [
      { id: 'monitor-controls', area: 'controls' },
      { id: 'monitor-production', area: 'production' },
    ],
  },
  parameters: {
    columns: 'minmax(1000px, 1fr) 365px',
    rows: 'minmax(0, 1fr)',
    areas: ['editor keypad'],
    blocks: [
      { id: 'parameter-editor', area: 'editor' },
      { id: 'parameter-keypad', area: 'keypad' },
    ],
  },
  statistics: {
    columns: 'minmax(0, 1fr)',
    rows: 'minmax(0, 1fr)',
    areas: ['statistics'],
    blocks: [{ id: 'statistics-table', area: 'statistics' }],
  },
  settings: {
    columns: 'minmax(0, 1fr) 420px',
    rows: 'minmax(0, 1fr)',
    areas: ['favorites server'],
    blocks: [
      { id: 'favorite-settings', area: 'favorites' },
      { id: 'server-settings', area: 'server' },
    ],
  },
}
