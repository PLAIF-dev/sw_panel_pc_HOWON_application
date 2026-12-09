import type { Key, ReactNode } from 'react'

export type TableColumn<Row> = {
  id: string
  title: ReactNode
  render: (row: Row) => ReactNode
}

export type TableStatus = { kind: 'loading' | 'empty' | 'error' | 'updating'; message: string }

export function DataTable<Row>({
  label, columns, rows, rowKey, status, header,
}: {
  label: string
  columns: TableColumn<Row>[]
  rows: Row[]
  rowKey: (row: Row) => Key
  status?: TableStatus
  header?: ReactNode
}) {
  const busy = status?.kind === 'loading' || status?.kind === 'updating'

  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={label} aria-busy={busy}>
      <table aria-label={label}>
        <thead>{header ?? <tr>{columns.map((column) => <th scope="col" key={column.id}>{column.title}</th>)}</tr>}</thead>
        <tbody>
          {status && (
            <tr><td colSpan={columns.length} className="table-status">
              <span role={status.kind === 'error' ? 'alert' : 'status'}>{status.message}</span>
            </td></tr>
          )}
          {(!status || status.kind === 'updating') && rows.map((row) => (
            <tr key={rowKey(row)}>{columns.map((column) => <td key={column.id}>{column.render(row)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
