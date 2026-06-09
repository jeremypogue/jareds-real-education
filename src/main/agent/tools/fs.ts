import { promises as fs } from 'fs'
import path from 'path'
import type { ToolDef } from './types'
import { rel, resolveInWorkspace, truncate } from './util'

const MAX_READ = 200_000

function diffPreview(oldStr: string, newStr: string): string {
  const cut = (s: string) => (s.length > 400 ? s.slice(0, 400) + '…' : s)
  return `- ${cut(oldStr).replace(/\n/g, '\n- ')}\n+ ${cut(newStr).replace(/\n/g, '\n+ ')}`
}

export const fsTools: ToolDef[] = [
  {
    name: 'read_file',
    description:
      'Read a UTF-8 text file from the workspace and return its contents. Large files are truncated.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to the workspace root.' }
      },
      required: ['path']
    },
    mutating: false,
    defaultPolicy: 'allow',
    async run(args, ctx) {
      const p = String(args.path ?? '')
      const abs = resolveInWorkspace(ctx.workspace, p)
      const stat = await fs.stat(abs)
      if (stat.isDirectory()) {
        return { ok: false, content: '', error: `${p} is a directory — use list_dir.` }
      }
      const raw = await fs.readFile(abs, 'utf8')
      const { text, truncated } = truncate(raw, MAX_READ)
      const note = truncated ? `\n\n[... truncated; full file is ${raw.length} chars ...]` : ''
      return {
        ok: true,
        content: text + note,
        display: `Read ${rel(ctx.workspace, abs)} · ${raw.split('\n').length} lines`
      }
    }
  },
  {
    name: 'write_file',
    description:
      'Create or overwrite a file with the given content. Parent directories are created as needed.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to the workspace root.' },
        content: { type: 'string', description: 'Full file content to write.' }
      },
      required: ['path', 'content']
    },
    mutating: true,
    defaultPolicy: 'ask',
    risk: (a) => `Write file "${a.path}" (overwrites if it exists)`,
    async run(args, ctx) {
      const p = String(args.path ?? '')
      const content = String(args.content ?? '')
      const abs = resolveInWorkspace(ctx.workspace, p)
      let existed = true
      try {
        await fs.access(abs)
      } catch {
        existed = false
      }
      await fs.mkdir(path.dirname(abs), { recursive: true })
      await fs.writeFile(abs, content, 'utf8')
      const verb = existed ? 'Overwrote' : 'Created'
      return {
        ok: true,
        content: `${verb} ${p} (${content.length} bytes, ${content.split('\n').length} lines).`,
        display: `${verb} ${rel(ctx.workspace, abs)}`
      }
    }
  },
  {
    name: 'edit_file',
    description:
      'Replace an exact substring in a file. old_string must match the file exactly and be unique unless replace_all is true.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to the workspace root.' },
        old_string: { type: 'string', description: 'Exact text to find (include surrounding context to make it unique).' },
        new_string: { type: 'string', description: 'Replacement text.' },
        replace_all: { type: 'boolean', description: 'Replace every occurrence. Default false.' }
      },
      required: ['path', 'old_string', 'new_string']
    },
    mutating: true,
    defaultPolicy: 'ask',
    risk: (a) => `Edit file "${a.path}"`,
    async run(args, ctx) {
      const p = String(args.path ?? '')
      const oldStr = String(args.old_string ?? '')
      const newStr = String(args.new_string ?? '')
      const replaceAll = Boolean(args.replace_all)
      if (!oldStr) return { ok: false, content: '', error: 'old_string must be non-empty.' }
      const abs = resolveInWorkspace(ctx.workspace, p)
      const raw = await fs.readFile(abs, 'utf8')
      const count = raw.split(oldStr).length - 1
      if (count === 0) {
        return { ok: false, content: '', error: `old_string was not found in ${p}.` }
      }
      if (count > 1 && !replaceAll) {
        return {
          ok: false,
          content: '',
          error: `old_string appears ${count} times in ${p}. Add surrounding context to make it unique, or set replace_all=true.`
        }
      }
      const updated = replaceAll ? raw.split(oldStr).join(newStr) : raw.replace(oldStr, newStr)
      await fs.writeFile(abs, updated, 'utf8')
      return {
        ok: true,
        content: `Edited ${p} — ${count} replacement${count > 1 ? 's' : ''}.`,
        display: diffPreview(oldStr, newStr)
      }
    }
  },
  {
    name: 'list_dir',
    description: 'List the entries of a directory in the workspace (directories first).',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Directory path relative to workspace root. Defaults to ".".' }
      },
      required: []
    },
    mutating: false,
    defaultPolicy: 'allow',
    async run(args, ctx) {
      const p = String(args.path ?? '.')
      const abs = resolveInWorkspace(ctx.workspace, p)
      const entries = await fs.readdir(abs, { withFileTypes: true })
      const dirs = entries
        .filter((e) => e.isDirectory())
        .map((e) => e.name + '/')
        .sort()
      const files = entries
        .filter((e) => !e.isDirectory())
        .map((e) => e.name)
        .sort()
      const list = [...dirs, ...files]
      return {
        ok: true,
        content: list.length ? list.join('\n') : '(empty directory)',
        display: `${rel(ctx.workspace, abs)} · ${dirs.length} dirs, ${files.length} files`
      }
    }
  }
]
