/**
 * Copies text to the clipboard using the async Clipboard API when available,
 * falling back to a hidden textarea + execCommand for older/non-HTTPS contexts.
 */
export async function copyTextToClipboard(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  if (typeof document === 'undefined') {
    throw new Error('Clipboard API is unavailable in this environment')
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  try {
    textarea.select()
    const copied = document.execCommand('copy')
    if (!copied) {
      throw new Error('Fallback clipboard copy command failed')
    }
  } finally {
    document.body.removeChild(textarea)
  }
}
