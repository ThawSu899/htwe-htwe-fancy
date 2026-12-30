import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()

function walkTsFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkTsFiles(fullPath, out)
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(fullPath)
    }
  }
  return out
}

describe('App integrity & regression smoke checks', () => {
  it('keeps public/sw.js STATIC_ASSETS unique and backed by real pages or public files', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8')
    const match = sw.match(/const STATIC_ASSETS = \[([\s\S]*?)\]/)
    expect(match).not.toBeNull()

    const assets = Array.from(match![1].matchAll(/'([^']+)'/g)).map((m) => m[1])
    expect(assets.length).toBeGreaterThan(0)

    const uniqueAssets = new Set(assets)
    expect(uniqueAssets.size).toBe(assets.length)

    for (const asset of assets) {
      if (asset.includes('.')) {
        const publicFile = path.join(ROOT, 'public', asset.replace(/^\//, ''))
        expect(fs.existsSync(publicFile), `Missing public asset: ${asset}`).toBe(true)
      } else {
        const routeDir = asset === '/' ? '' : asset.replace(/^\//, '')
        const pageFile = path.join(ROOT, 'src/app', routeDir, 'page.tsx')
        expect(fs.existsSync(pageFile), `Missing route page for SW asset: ${asset}`).toBe(true)
      }
    }
  })

  it('keeps public/manifest.json icons present on disk', () => {
    const raw = fs.readFileSync(path.join(ROOT, 'public/manifest.json'), 'utf8')
    const manifest = JSON.parse(raw) as { icons: { src: string }[] }
    expect(manifest.icons.length).toBeGreaterThan(0)

    for (const icon of manifest.icons) {
      const iconPath = path.join(ROOT, 'public', icon.src.replace(/^\//, ''))
      expect(fs.existsSync(iconPath), `Missing manifest icon: ${icon.src}`).toBe(true)
    }
  })

  it('ensures modal close <X /> buttons in src/ always expose aria-label', () => {
    const files = walkTsFiles(path.join(ROOT, 'src'))
    const unlabeled: string[] = []

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      const buttons = Array.from(content.matchAll(/<button\b[\s\S]*?<\/button>/g))
      for (const m of buttons) {
        const snippet = m[0]
        if (/<X\b[^>]*\/>/.test(snippet) && !/aria-label=/.test(snippet)) {
          const line = content.slice(0, m.index).split(/\r?\n/).length
          unlabeled.push(`${path.relative(ROOT, file)}:${line}`)
        }
      }
    }

    expect(unlabeled).toEqual([])
  })

  it('ensures grid gap-* containers explicitly set grid-cols-* to prevent 375px overflow', () => {
    const files = walkTsFiles(path.join(ROOT, 'src'))
    const missingCols: string[] = []

    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
      lines.forEach((line, idx) => {
        if (
          /className=.*\bgrid\s+gap-/.test(line) &&
          !/grid-cols-/.test(line) &&
          !/inline-grid/.test(line) &&
          !/grid-flow/.test(line)
        ) {
          missingCols.push(`${path.relative(ROOT, file)}:${idx + 1}`)
        }
      })
    }

    expect(missingCols).toEqual([])
  })

  it('ensures navigation href targets in Header and BottomNav map to real pages', () => {
    const navFiles = ['src/components/Header.tsx', 'src/components/BottomNav.tsx']
    const checkedHrefs = new Set<string>()
    const missingPages: string[] = []

    for (const relPath of navFiles) {
      const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8')
      const matches = Array.from(content.matchAll(/href\s*[:=]\s*['"](\/[^'"]*)['"]/g))
      for (const m of matches) {
        const href = m[1]
        checkedHrefs.add(href)
        const routeDir = href === '/' ? '' : href.replace(/^\//, '')
        const pageFile = path.join(ROOT, 'src/app', routeDir, 'page.tsx')
        if (!fs.existsSync(pageFile)) {
          missingPages.push(`${relPath} -> ${href}`)
        }
      }
    }

    expect(checkedHrefs.size).toBeGreaterThan(0)
    expect(missingPages).toEqual([])
  })

  it('ensures fixed inset-0 modal overlays expose role="dialog" and aria-modal="true"', () => {
    const files = walkTsFiles(path.join(ROOT, 'src'))
    const missingDialogAttrs: string[] = []

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      const overlays = Array.from(content.matchAll(/<div\b([^>]*fixed\s+inset-0[^>]*)>/g))
      for (const m of overlays) {
        const attrs = m[1]
        if (!/role=["']dialog["']/.test(attrs) || !/aria-modal=["']true["']/.test(attrs)) {
          const line = content.slice(0, m.index).split(/\r?\n/).length
          missingDialogAttrs.push(`${path.relative(ROOT, file)}:${line}`)
        }
      }
    }

    expect(missingDialogAttrs).toEqual([])
  })

  it('ensures every button in src/ explicitly declares a type attribute', () => {
    const files = walkTsFiles(path.join(ROOT, 'src'))
    const missingType: string[] = []

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      const buttons = Array.from(content.matchAll(/<button\b([^>]*)>/g))
      for (const m of buttons) {
        if (!/\btype=/.test(m[1])) {
          const line = content.slice(0, m.index).split(/\r?\n/).length
          missingType.push(`${path.relative(ROOT, file)}:${line}`)
        }
      }
    }

    expect(missingType).toEqual([])
  })

  it('ensures clipboard writes go through src/lib/utils/clipboard.ts', () => {
    const files = walkTsFiles(path.join(ROOT, 'src'))
    const rawClipboard: string[] = []

    for (const file of files) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/')
      if (rel === 'src/lib/utils/clipboard.ts') continue
      const content = fs.readFileSync(file, 'utf8')
      if (/navigator\.clipboard\b|document\.execCommand\(\s*['"]copy['"]\s*\)/.test(content)) {
        rawClipboard.push(rel)
      }
    }

    expect(rawClipboard).toEqual([])
  })

  it('ensures CSV downloads go through src/lib/utils/csv.ts (except JSON backup)', () => {
    const files = walkTsFiles(path.join(ROOT, 'src'))
    const rawDownloads: string[] = []
    const allowed = new Set([
      'src/lib/utils/csv.ts',
      'src/components/audit/SyncQueueAndBackupPanel.tsx',
    ])

    for (const file of files) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/')
      if (allowed.has(rel)) continue
      const content = fs.readFileSync(file, 'utf8')
      if (/URL\.createObjectURL\(/.test(content)) {
        rawDownloads.push(rel)
      }
    }

    expect(rawDownloads).toEqual([])
  })
})
