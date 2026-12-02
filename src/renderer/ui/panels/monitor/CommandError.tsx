export function CommandError({ message }: { message: string | null }) {
  return <p className="helper-text command-message" role="alert">{message}</p>
}
