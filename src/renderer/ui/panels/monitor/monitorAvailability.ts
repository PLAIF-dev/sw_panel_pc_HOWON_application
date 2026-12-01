import { messages } from '../../../../shared/ko-KR'
import type { RecipeCommand } from '../../connection/panelApi'
import { isActiveRun, recipeCommandBlock } from '../../connection/recipeCommands'
import { robotProxyStatusLabels } from '../../robotProxyStatus'
import type { ServerConnectionSnapshot } from '../../serverConnectionStore'

type CommandBlock = NonNullable<ReturnType<typeof recipeCommandBlock>>

const commandBlockLabels: Record<Exclude<CommandBlock, 'access-inactive' | 'proxy-offline'>, string> = {
  'api-offline': 'API 서버 연결 필요',
  'mode-changing': messages.modeChangePending,
  'mode-unknown': '제어 모드 확인 중',
  'external-mode': '수동제어 모드 필요',
  'recipe-unselected': '레시피 선택 필요',
  'run-state-unknown': '실행 상태 확인 중',
  'recipe-unavailable': '레시피 목록 확인 필요',
  'no-active-run': '정지할 실행 없음',
  'stop-in-progress': '종료 처리 중',
  'hub-offline': '실시간 연결 대기',
  'subscription-pending': '레시피 구독 대기',
  'not-running': '실행 중에 가능',
  'stream-paused': '스트림 복구 필요',
  'not-paused': '일시정지 후 가능',
  'active-run': '실행 중인 레시피가 있음',
}

export function commandUnavailableReason(connection: ServerConnectionSnapshot, recipeId: string | undefined, action: RecipeCommand) {
  if (connection.command) return connection.command === action ? '처리 중…' : '다른 명령 처리 중'
  const block = recipeCommandBlock(connection, recipeId, action)
  if (block === null) return null
  if (block === 'proxy-offline') return `프록시 ${robotProxyStatusLabels[connection.proxy]}`
  if (block !== 'access-inactive') return commandBlockLabels[block]

  if (connection.access === 'waiting') {
    return connection.accessPosition ? `제어 접속 대기 · ${connection.accessPosition}번째` : '제어 접속 대기'
  }
  return connection.access === 'unavailable' ? '제어 접속 확인 필요' : '제어 접속 확인 중'
}

export function favoritesNotice(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return '서버에 연결되면 즐겨찾기를 확인할 수 있습니다.'
  if (connection.recipesError) return '서버에서 레시피 목록을 불러오지 못했습니다.'
  if (connection.recipes === null) return '레시피 목록을 불러오는 중입니다.'
  return '설정에서 자주 쓰는 레시피를 등록해 주세요.'
}

export function manualControlsReason(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return 'API 서버 연결이 필요합니다.'
  if (connection.mode === null) return '제어 모드를 확인하는 중입니다.'
  if (connection.mode !== 'manual') return '수동제어 모드에서 조작할 수 있습니다.'
  if (connection.runs === null) return '레시피 실행 상태를 확인하는 중입니다.'
  if ([...connection.runs.values()].some(isActiveRun)) return '실행 중인 레시피가 종료되면 조작 조건을 다시 확인합니다.'
  if (connection.proxy !== 'connected') return null
  return '핸드가이디드와 자력 제어는 장비 연동 대기 중입니다.'
}
