import type { ComponentProps } from 'react'
import { messages } from '../../../../shared/ko-KR'
import type { TouchButton } from '../../components/TouchButton'
import type { RecipeCommand } from '../../connection/panelApi'

type RecipeExecutionAction = {
  label: string
  variant?: ComponentProps<typeof TouchButton>['variant']
}

export const recipeExecutionActions: Record<RecipeCommand, RecipeExecutionAction> = {
  run: { label: messages.run, variant: 'primary' },
  pause: { label: messages.pause },
  resume: { label: messages.resume },
  stop: { label: messages.stop, variant: 'danger-outline' },
}

export const recipeExecutionCommands = Object.keys(recipeExecutionActions) as RecipeCommand[]
