import path from 'path'
import { ToolError } from './types'

/**
 * Resolve a model-supplied path against the workspace and REFUSE anything that
 * escapes it. This is the safety backbone — every filesystem tool routes
 * through here so the agent can never touch files outside the chosen folder.
 */
export function resolveInWorkspace(workspace: string | null, p: string): string {
  if (!workspace) {
    throw new ToolError('No workspace is selected. Pick a workspace folder first (top bar).')
  }
  const target = path.resolve(workspace, p ?? '.')
  const rel = path.relative(workspace, target)
  if (rel === '') return target
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new ToolError(
      `Path "${p}" escapes the workspace. File operations are confined to the workspace root.`
    )
  }
  return target
}

/** Path relative to the workspace, for display. */
export function rel(workspace: string | null, abs: string): string {
  if (!workspace) return abs
  const r = path.relative(workspace, abs)
  return r === '' ? '.' : r
}

export function truncate(text: string, max = 60000): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false }
  return { text: text.slice(0, max), truncated: true }
}

/** Heuristic: treat a buffer with NUL bytes in its head as binary. */
export function isBinary(buf: Buffer): boolean {
  const n = Math.min(buf.length, 8000)
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true
  return false
}

export const DEFAULT_IGNORE = [
  '**/node_modules/**',
  '**/.git/**',
  '**/dist/**',
  '**/out/**',
  '**/.vite/**',
  '**/.next/**',
  '**/coverage/**'
]
