import { promises as fs } from 'fs'
import fg from 'fast-glob'
import type { ToolDef } from './types'
import { ToolError } from './types'
import { DEFAULT_IGNORE, isBinary, rel, resolveInWorkspace } from './util'

const MAX_GLOB = 500
const MAX_GREP = 300

export const searchTools: ToolDef[] = [
  {
    name: 'glob',
    description:
      'Find files by glob pattern (e.g. "src/**/*.ts"). Returns matching paths. node_modules/.git and build dirs are ignored.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Glob pattern, relative to the search base.' },
        path: { type: 'string', description: 'Base directory relative to workspace. Defaults to ".".' }
      },
      required: ['pattern']
    },
    mutating: false,
    defaultPolicy: 'allow',
    async run(args, ctx) {
      const pattern = String(args.pattern ?? '')
      if (!pattern) return { ok: false, content: '', error: 'pattern is required.' }
      const base = resolveInWorkspace(ctx.workspace, String(args.path ?? '.'))
      const matches = await fg(pattern, {
        cwd: base,
        ignore: DEFAULT_IGNORE,
        onlyFiles: true,
        dot: false,
        suppressErrors: true
      })
      const capped = matches.slice(0, MAX_GLOB)
      const note = matches.length > MAX_GLOB ? `\n[... ${matches.length - MAX_GLOB} more ...]` : ''
      return {
        ok: true,
        content: capped.length ? capped.join('\n') + note : 'No files matched.',
        display: `${matches.length} match(es) · ${pattern}`
      }
    }
  },
  {
    name: 'grep',
    description:
      'Search file contents with a regular expression. Returns matches as "path:line: text". Binary files and build dirs are skipped.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'JavaScript regular expression.' },
        glob: { type: 'string', description: 'File filter glob (e.g. "**/*.ts"). Defaults to all files.' },
        ignore_case: { type: 'boolean', description: 'Case-insensitive match. Default false.' }
      },
      required: ['pattern']
    },
    mutating: false,
    defaultPolicy: 'allow',
    async run(args, ctx) {
      if (!ctx.workspace) throw new ToolError('No workspace selected.')
      const pattern = String(args.pattern ?? '')
      const fileGlob = String(args.glob ?? '**/*')
      let re: RegExp
      try {
        re = new RegExp(pattern, args.ignore_case ? 'i' : '')
      } catch (e: any) {
        return { ok: false, content: '', error: `Invalid regex: ${e.message}` }
      }
      const files = await fg(fileGlob, {
        cwd: ctx.workspace,
        ignore: DEFAULT_IGNORE,
        onlyFiles: true,
        absolute: true,
        suppressErrors: true
      })
      const out: string[] = []
      let scanned = 0
      for (const file of files) {
        if (out.length >= MAX_GREP || ctx.signal.aborted) break
        let buf: Buffer
        try {
          buf = await fs.readFile(file)
        } catch {
          continue
        }
        if (isBinary(buf)) continue
        scanned++
        const lines = buf.toString('utf8').split('\n')
        for (let i = 0; i < lines.length; i++) {
          if (re.test(lines[i])) {
            out.push(`${rel(ctx.workspace, file)}:${i + 1}: ${lines[i].trim().slice(0, 200)}`)
            if (out.length >= MAX_GREP) break
          }
        }
      }
      return {
        ok: true,
        content: out.length ? out.join('\n') : `No matches across ${scanned} files.`,
        display: `${out.length} line(s) matched`
      }
    }
  }
]
