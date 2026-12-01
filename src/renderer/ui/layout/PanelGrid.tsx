import type { CSSProperties, ReactNode } from 'react'
import { panelLayouts, type PanelBlockId, type PanelId } from './panelLayoutConfig'

type PanelGridProps = {
  panel: PanelId
  blocks: Partial<Record<PanelBlockId, ReactNode>>
}

export function PanelGrid({ panel, blocks }: PanelGridProps) {
  const definition = panelLayouts[panel]
  const issues = validateLayout(definition, blocks)

  if (issues.length > 0) {
    return (
      <div className="panel-layout-error" role="alert">
        <strong>화면 레이아웃 설정 오류</strong>
        <span>{issues.join(' · ')}</span>
      </div>
    )
  }

  return (
    <div
      className={`configured-grid configured-grid-${panel}`}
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
    issues.push('Grid 영역의 모든 행에 같은 수의 칸이 필요합니다.')
  }

  for (const area of knownAreas) {
    const cells = grid.flatMap((row, y) => row.flatMap((cell, x) => cell === area ? [{ x, y }] : []))
    const columns = cells.map(({ x }) => x)
    const rows = cells.map(({ y }) => y)
    const width = Math.max(...columns) - Math.min(...columns) + 1
    const height = Math.max(...rows) - Math.min(...rows) + 1
    if (cells.length !== width * height) issues.push(`영역 '${area}'는 하나의 직사각형이어야 합니다.`)
  }
  const placedIds = new Set<string>()
  const placedAreas = new Set<string>()

  for (const placement of layout.blocks) {
    if (placedIds.has(placement.id)) issues.push(`블록 '${placement.id}'가 중복 등록되었습니다.`)
    if (placedAreas.has(placement.area)) issues.push(`영역 '${placement.area}'에 블록이 중복 배치되었습니다.`)
    if (!knownAreas.has(placement.area)) issues.push(`영역 '${placement.area}'가 Grid 정의에 없습니다.`)
    if (!Object.hasOwn(blocks, placement.id) || blocks[placement.id] == null) issues.push(`블록 '${placement.id}'가 등록되지 않았습니다.`)
    placedIds.add(placement.id)
    placedAreas.add(placement.area)
  }

  for (const id of Object.keys(blocks)) {
    if (!placedIds.has(id)) issues.push(`블록 '${id}'의 Grid 배치가 없습니다.`)
  }

  for (const area of knownAreas) {
    if (!placedAreas.has(area)) issues.push(`영역 '${area}'에 배치된 블록이 없습니다.`)
  }

  return issues
}
