import { messages } from '../../../shared/ko-KR'
export function withTimeout<T>(request: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(messages.hubTimeout)), milliseconds)
    void request.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}
