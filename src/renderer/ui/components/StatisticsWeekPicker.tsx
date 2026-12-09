import { useId } from 'react'
import { messages } from '../../../shared/ko-KR'
import { statisticsWeek, weekStart, type DateRange } from '../connection/dailyStatistics'
import { TouchButton } from './TouchButton'

const dayMs = 86_400_000
const weekdays = Array.from('일월화수목금토')

export function StatisticsWeekPicker({ limits, range, onSelect, disabled }: {
  limits: DateRange
  range: DateRange
  onSelect: (range: DateRange) => void
  disabled: boolean
}) {
  const id = useId()
  const [year, month] = limits.end.split('-').map(Number)
  const months = [Date.UTC(year, month - 2, 1), Date.UTC(year, month - 1, 1)]

  return <div className="statistics-period">
    <span>{range.start} ~ {range.end}</span>
    <TouchButton popoverTarget={id} aria-haspopup="dialog" disabled={disabled}>{messages.changeStatisticsPeriod}</TouchButton>
    <div id={id} popover="auto" role="dialog" aria-label={messages.changeStatisticsPeriod} className="statistics-week-popup">
      {months.map((first, index) => {
        const last = Date.UTC(year, month - 1 + index, 0)
        const firstWeek = weekStart(index === 0 ? Math.min(first, Date.parse(limits.start)) : first)
        const monthLabel = new Date(first).toISOString().slice(0, 7)
        const weeks = Array.from({ length: Math.floor((last - firstWeek) / (7 * dayMs)) + 1 }, (_, i) => firstWeek + i * 7 * dayMs)
        return <section key={first} aria-label={monthLabel} className="statistics-week-month">
          <h3>{new Date(first).getUTCFullYear()}년 {new Date(first).getUTCMonth() + 1}월</h3>
          <div className="statistics-week-days" aria-hidden="true">
            {weekdays.map(day => <span key={day}>{day}</span>)}
          </div>
          {weeks.map((week) => {
            const selected = statisticsWeek(week, limits)
            return <TouchButton key={week} className="statistics-week-row" disabled={selected.start > selected.end}
              selected={selected.start === range.start && selected.end === range.end}
              aria-label={selected.start + ' ~ ' + selected.end}
              popoverTarget={id} popoverTargetAction="hide" onClick={() => onSelect(selected)}>
              {weekdays.map((day, offset) => {
                const date = new Date(week + offset * dayMs)
                const iso = date.toISOString().slice(0, 10)
                const outside = iso < limits.start || iso > limits.end
                const className = outside ? 'outside-period' : !iso.startsWith(monthLabel) ? 'outside-month' : undefined
                const title = outside ? messages.statisticsOutsidePeriod : undefined
                return <span key={day} className={className} title={title}>{date.getUTCDate()}</span>
              })}
            </TouchButton>
          })}
        </section>
      })}
    </div>
  </div>
}
