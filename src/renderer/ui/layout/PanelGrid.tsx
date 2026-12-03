import { messages } from '../../../shared/ko-KR'
import type { CSSProperties, FocusEventHandler, ReactNode } from 'react'
import { panelLayouts, type PanelBlockId, type PanelId } from './panelLayoutConfig'

type PanelGridProps = {
  panel: PanelId
  blocks: Partial<Record<PanelBlockId, ReactNode>>
  onBlur?: FocusEventHandler<HTMLDivElement>
}

export function PanelGrid({ panel, blocks, onBlur }: PanelGridProps) {
  const definition = panelLayouts[panel]
  const issues = validateLayout(definition, blocks)

  if (issues.length > 0) {
    return (
      <div className="panel-layout-error" role="alert">
        <strong>{messages.gridLayoutError}</strong>
        <span>{issues.join(' · ')}</span>
      </div>
    )
  }

  return (
    <div
      className={`configured-grid configured-grid-${panel}`}
      onBlur={onBlur}
      style={{
        gridTemplateColumns: definition.columns,
        gridTemplateRows: definition.rows,
        gridTemplateAreas: definition.areas.map((row) => `"${row}"`).join(' '),
      } as CSSProperties}
    >
      {definition.blocks.map(({ id, area }) => (
        <div className="configured-grid-block" style={{ gridArea: area }} key={id}>
          {blocks[id]}
        </div>
      ))}
    </div>
  )
}

function validateLayout(layout: (typeof panelLayouts)[PanelId], blocks: PanelGridProps['blocks']) {
  const issues: string[] = []
  const grid = layout.areas.map((row) => row.trim().split(/\s+/))
  const knownAreas = new Set(grid.flat().filter((area) => !/^\.+$/.test(area)))
  if (!grid.length || grid.some((row) => row.length !== grid[0].length || row.includes(''))) {
    issues.push(messages.gridRowWidthMismatch)
  }

  for (const area of knownAreas) {
    const cells = grid.flatMap((row, y) => row.flatMap((cell, x) => cell === area ? [{ x, y }] : []))
    const columns = cells.map(({ x }) => x)
    const rows = cells.map(({ y }) => y)
    const width = Math.max(...columns) - Math.min(...columns) + 1
    const height = Math.max(...rows) - Math.min(...rows) + 1
    if (cells.length !== width * height) issues.push(messages.gridAreaMustBeRectangular(area))
  }
  const placedIds = new Set<string>()
  const placedAreas = new Set<string>()

  for (const placement of layout.blocks) {
    if (placedIds.has(placement.id)) issues.push(messages.duplicateGridBlock(placement.id))
    if (placedAreas.has(placement.area)) issues.push(messages.duplicateGridArea(placement.area))
    if (!knownAreas.has(placement.area)) issues.push(messages.unknownGridArea(placement.area))
    if (!Object.hasOwn(blocks, placement.id) || blocks[placement.id] == null) issues.push(messages.missingGridBlock(placement.id))
    placedIds.add(placement.id)
    placedAreas.add(placement.area)
  }

  for (const id of Object.keys(blocks)) {
    if (!placedIds.has(id)) issues.push(messages.missingGridPlacement(id))
  }

  for (const area of knownAreas) {
    if (!placedAreas.has(area)) issues.push(messages.emptyGridArea(area))
  }

  return issues
}
