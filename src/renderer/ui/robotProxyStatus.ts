export type RobotProxyStatus = 'unknown' | 'connecting' | 'connected' | 'disconnected'

export const robotProxyStatusLabels: Record<RobotProxyStatus, string> = {
  unknown: '상태 확인 대기',
  connecting: '미연결 (연결 시도 중)',
  connected: '연결됨',
  disconnected: '연결 끊김',
}
