import { Pause, Play, Square, StepForward, type LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { messages } from '../../../../shared/ko-KR'
import type { TouchButton } from '../../components/TouchButton'
import type { RecipeCommand } from '../../connection/panelApi'

type RecipeExecutionAction = {
  icon: LucideIcon
  label: string
  variant?: ComponentProps<typeof TouchButton>['variant']
}

export const recipeExecutionActions: Record<RecipeCommand, RecipeExecutionAction> = {
  run: { icon: Play, label: messages.run, variant: 'primary' },
  pause: { icon: Pause, label: messages.pause },
  resume: { icon: StepForward, label: messages.resume },
  stop: { icon: Square, label: messages.stop, variant: 'danger-outline' },
}

export const recipeExecutionCommands = Object.keys(recipeExecutionActions) as RecipeCommand[]
