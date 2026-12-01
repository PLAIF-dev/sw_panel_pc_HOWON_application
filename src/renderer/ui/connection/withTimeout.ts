export function withTimeout<T>(request: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('실시간 연결 응답 시간 초과')), milliseconds)
    void request.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}
