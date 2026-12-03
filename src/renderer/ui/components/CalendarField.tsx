import { useId, useState } from 'react'
import { TouchButton } from './TouchButton'
import type { DateRange } from '../connection/dailyStatistics'

function monthStart(month: string, offset: number) {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + offset, 1))
}

export function CalendarField({ label, value, limits, onChange }: {
  label: string
  limits: DateRange
  value: string
  onChange: (date: string) => void
}) {
  const id = useId()
  const [month, setMonth] = useState(value.slice(0, 7))
  const firstMonth = limits.start.slice(0, 7)
  const lastMonth = limits.end.slice(0, 7)
  const next = monthStart(month, 1)
  const days = new Date(next.getTime() - 1).getUTCDate()
  const move = (offset: number) => setMonth(monthStart(month, offset).toISOString().slice(0, 7))

  return <div className="calendar-field">
    <span>{label}</span>
    <TouchButton popoverTarget={id} aria-label={label + ' ' + value}
      onClick={() => setMonth(value < limits.start ? firstMonth : value.slice(0, 7))}>{value}</TouchButton>
    <div id={id} popover="auto" role="dialog" aria-label={label} className="calendar-popup">
      <div className="calendar-month">
        <TouchButton aria-label="이전 달" disabled={month <= firstMonth} onClick={() => move(-1)}>‹</TouchButton>
        <strong>{month}</strong>
        <TouchButton aria-label="다음 달" disabled={month >= lastMonth} onClick={() => move(1)}>›</TouchButton>
      </div>
      <div className="calendar-days">
        {Array.from('일월화수목금토', day => <span key={day}>{day}</span>)}
        {Array.from({ length: days }, (_, index) => {
          const date = month + '-' + String(index + 1).padStart(2, '0')
          return <TouchButton key={date} aria-label={date} selected={date === value} disabled={date < limits.start || date > limits.end}
            style={index === 0 ? { gridColumnStart: monthStart(month, 0).getUTCDay() + 1 } : undefined}
            popoverTarget={id} popoverTargetAction="hide" onClick={() => onChange(date)}>{index + 1}</TouchButton>
        })}
      </div>
    </div>
  </div>
}
