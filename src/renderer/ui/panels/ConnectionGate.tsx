import type { ReactNode } from 'react'

export function ConnectionGate({ connected, children }: { connected: boolean; children: ReactNode }) {
  return (
    <div className={`connection-gate ${connected ? 'is-connected' : 'is-dimmed'}`} aria-disabled={!connected} inert={!connected}>
      {children}
    </div>
  )
}
