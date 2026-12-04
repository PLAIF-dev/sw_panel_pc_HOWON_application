// 개발용 예시 비트와 문구. 장비마다 독립적인 비트마스크를 사용한다.
export const sampleAlarmBits = {
  robot: [
    { bit: 0x01, message: '로봇 · 비상 정지' },
    { bit: 0x04, message: '로봇 · 서보 오류' },
  ],
  carriage: [
    { bit: 0x01, message: '캐리지 · 주행 오류' },
    { bit: 0x02, message: '캐리지 · 위치 센서 오류' },
  ],
} as const

export type SampleAlarmMasks = Record<keyof typeof sampleAlarmBits, number>

function combinedMask(bits: readonly { bit: number }[]) {
  return bits.reduce((mask, { bit }) => mask | bit, 0)
}

export const sampleAlarmMasks: SampleAlarmMasks = {
  robot: import.meta.env.DEV ? combinedMask(sampleAlarmBits.robot) : 0,
  carriage: import.meta.env.DEV ? combinedMask(sampleAlarmBits.carriage) : 0,
}
