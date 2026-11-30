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
  const knownAreas = new Set(layout.areas.flatMap((row) => row.trim().split(/\s+/)))
  const placedIds = new Set<string>()
  const placedAreas = new Set<string>()

  for (const placement of layout.blocks) {
    if (placedIds.has(placement.id)) issues.push(`블록 '${placement.id}'가 중복 등록되었습니다.`)
    if (placedAreas.has(placement.area)) issues.push(`영역 '${placement.area}'에 블록이 중복 배치되었습니다.`)
    if (!knownAreas.has(placement.area)) issues.push(`영역 '${placement.area}'가 Grid 정의에 없습니다.`)
    if (!(placement.id in blocks)) issues.push(`블록 '${placement.id}'가 등록되지 않았습니다.`)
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
