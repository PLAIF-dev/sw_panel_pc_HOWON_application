import { useState } from 'react'

export function usePagination(count: number | undefined, pageSize: number) {
  const [page, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil((count ?? 0) / pageSize))
  if (count !== undefined && page > pages) setPage(pages)
  const offset = (page - 1) * pageSize
  return { page, pages, setPage, offset, end: offset + pageSize }
}
