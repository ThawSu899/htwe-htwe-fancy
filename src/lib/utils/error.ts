export function getErrorMessage(err: unknown, fallback = 'မမျှော်လင့်သော အမှားတစ်ခု ဖြစ်ပေါ်ပါသည်'): string {
  if (err instanceof Error && err.message) {
    return err.message
  }
  if (typeof err === 'string' && err.trim()) {
    return err
  }
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message
    if (typeof msg === 'string' && msg.trim()) {
      return msg
    }
  }
  return fallback
}
