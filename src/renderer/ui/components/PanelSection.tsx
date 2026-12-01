import { LockKeyhole } from 'lucide-react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'

type PanelSectionProps = {
  as?: 'section' | 'aside'
  className?: string
  title: string
  titleLevel?: 1 | 2
  titleAccessory?: ReactNode
  detail?: ReactNode
  description?: string
  overlay?: string
  children: ReactNode
}

export function PanelSection({
  as: Container = 'section',
  className = '',
  title,
  titleLevel = 2,
  titleAccessory,
  detail,
  description,
  overlay,
  children,
}: PanelSectionProps) {
  const Title = titleLevel === 1 ? 'h1' : 'h2'

  return (
    <Container className={`panel ${className}${overlay ? ' panel-blocked' : ''}`}>
      <div className="panel-content" inert={Boolean(overlay)}>
        <div className="section-heading">
          <div className={titleAccessory ? 'section-heading-title' : undefined}>
            <Title>{title}</Title>
            {titleAccessory}
          </div>
          {detail}
        </div>
        {description && <p className="panel-description">{description}</p>}
        {children}
      </div>
      {overlay && (
        <div className="panel-overlay" role="status">
          <strong><LockKeyhole size={22} aria-hidden="true" />{overlay}</strong>
        </div>
      )}
    </Container>
  )
}


export function PanelCard({ className = '', ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={`panel-card ${className}`} {...props} />
}
