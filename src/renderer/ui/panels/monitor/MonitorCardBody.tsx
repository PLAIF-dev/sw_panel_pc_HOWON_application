import { LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'

export type MonitorCardOverlay = {
  title: string
  reason: string
  detail?: string
}

export function MonitorCardBody({ children, overlay }: { children?: ReactNode; overlay?: MonitorCardOverlay }) {
  return (
    <div className="monitor-card-body">
      {children && <div className="monitor-card-content" inert={Boolean(overlay)}>{children}</div>}
      {overlay && (
        <div className="monitor-card-overlay" role="status">
          <div className="monitor-card-overlay-message">
            <LockKeyhole size={20} aria-hidden="true" />
            <div>
              <strong>{overlay.title}</strong>
              <p>{overlay.reason}</p>
              {overlay.detail && <p>{overlay.detail}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
