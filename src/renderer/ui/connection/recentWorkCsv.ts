export const recentWorkCsvTag = 'recent-work-csv'

const columnCount = 12
const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/

function readColumns(message: string) {
  const columns: string[] = []
  const field = /(?:"((?:[^"\r\n]|"")*)"|([^,"\r\n]*))(,|$)/y
  for (let column = 0; column < columnCount; column++) {
    const match = field.exec(message)
    if (!match) return
    columns.push(match[1]?.replaceAll('""', '"') ?? match[2])
    if (!match[3] && field.lastIndex === message.length) return columns
  }
}

export function readRecentWorkCsv(message: string | null | undefined) {
  if (typeof message !== 'string') return
  const columns = readColumns(message)
  if (columns?.length !== columnCount) return
  const times = [0, 3, 4, 7, 10, 11].map(index => {
    const value = columns[index]
    return isoTimestamp.test(value) ? Date.parse(value) : NaN
  })
  if (times.some((time, i) => !Number.isFinite(time) || (i > 0 && time < times[i - 1]))) return
  return { columns, times }
}
