import fs from 'node:fs'
import path from 'node:path'
import { findQaPackageDir } from '../resolve-peer.ts'

export const SUPPORTED_LOCALES = ['zh-CN', 'ja', 'en']
export const DECK_THEMES = ['default', 'engineering-blueprint']
export const SLIDE_DENSITIES = ['auto', 'low', 'regular', 'full']

const findWorkspaceRoot = (startDir: string): string | undefined => {
  let dir = startDir
  while (true) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) as { name?: string }
      if (pkg.name === 'slidecraft-workspace') return dir
    } catch {
      // continue walking upward
    }
    const parent = path.dirname(dir)
    if (parent === dir) return undefined
    dir = parent
  }
}

export const REPO_ROOT = findWorkspaceRoot(findQaPackageDir()) ?? findQaPackageDir()
export const DEFAULT_CONTENT_ENTRY = path.join(REPO_ROOT, 'decks/demo/index.ts')
export const DEFAULT_CONTENT_ENTRIES = [
  DEFAULT_CONTENT_ENTRY,
  path.join(REPO_ROOT, 'decks/blueprint/index.ts'),
]
