import { describe, it, expect, vi, afterEach } from 'vitest'
import { copyTextToClipboard } from '@/lib/utils/clipboard'

describe('copyTextToClipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uses navigator.clipboard.writeText when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await copyTextToClipboard('မင်္ဂလာပါ')
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith('မင်္ဂလာပါ')
  })

  it('throws cleanly when neither clipboard API nor document is available', async () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('document', undefined)

    await expect(copyTextToClipboard('test')).rejects.toThrow(
      'Clipboard API is unavailable'
    )
  })
})
