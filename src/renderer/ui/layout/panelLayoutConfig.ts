export type PanelId = 'monitor' | 'parameters' | 'statistics' | 'settings'

export type PanelBlockId =
  | 'monitor-controls'
  | 'monitor-production'
  | 'parameter-editor'
  | 'parameter-keypad'
  | 'statistics-table'
  | 'recent-work-table'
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

export const panelLayouts: Record<PanelId, PanelLayoutDefinition> = {
  monitor: {
    columns: 'minmax(525px, 0.9fr) minmax(640px, 1.1fr)',
    rows: 'minmax(0, 1fr)',
    areas: ['controls production'],
    blocks: [
      { id: 'monitor-controls', area: 'controls' },
      { id: 'monitor-production', area: 'production' },
    ],
  },
  parameters: {
    columns: 'minmax(1000px, 1fr) clamp(365px, 24vw, 450px)',
    rows: 'minmax(0, 1fr)',
    areas: ['editor keypad'],
    blocks: [
      { id: 'parameter-editor', area: 'editor' },
      { id: 'parameter-keypad', area: 'keypad' },
    ],
  },
  statistics: {
    columns: 'minmax(0, 1fr)',
    rows: 'var(--daily-statistics-height) minmax(max-content, 1fr)',
    areas: ['statistics', 'recent'],
    blocks: [
      { id: 'statistics-table', area: 'statistics' },
      { id: 'recent-work-table', area: 'recent' },
    ],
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
