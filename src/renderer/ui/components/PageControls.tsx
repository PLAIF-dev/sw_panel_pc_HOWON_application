import { TouchButton } from './TouchButton'

export function PageControls({ page, pages, onChange }: {
  page: number
  pages: number
  onChange: (page: number) => void
}) {
  if (pages <= 1) return null
  return <nav className="page-controls" aria-label="페이지 이동">
    <TouchButton disabled={page <= 1} onClick={() => onChange(page - 1)}>이전</TouchButton>
    <span aria-live="polite">{page} / {pages}</span>
    <TouchButton disabled={page >= pages} onClick={() => onChange(page + 1)}>다음</TouchButton>
  </nav>
}
