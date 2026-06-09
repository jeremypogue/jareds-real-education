import { spawn } from 'child_process'
import type { ToolDef } from './types'
import { truncate } from './util'

export const shellTools: ToolDef[] = [
  {
    name: 'run_shell',
    description:
      'Run a shell command in the workspace and return combined stdout/stderr plus the exit code. Use for builds, tests, git, and scripts. Output streams live to the UI.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The command line to execute (runs via the system shell).' },
        timeout_ms: { type: 'number', description: 'Kill the command after this many ms. Default 120000, max 600000.' }
      },
      required: ['command']
    },
    mutating: true,
    defaultPolicy: 'ask',
    risk: (a) => `Run shell command:\n${String(a.command).slice(0, 300)}`,
    run(args, ctx) {
      return new Promise((resolve) => {
        const command = String(args.command ?? '')
        if (!command.trim()) return resolve({ ok: false, content: '', error: 'Empty command.' })
        if (!ctx.workspace) return resolve({ ok: false, content: '', error: 'No workspace selected.' })

        const timeout = Math.min(Number(args.timeout_ms) || 120_000, 600_000)
        const child = spawn(command, { cwd: ctx.workspace, shell: true })
        let out = ''
        let killed = false

        const onAbort = () => {
          killed = true
          child.kill()
        }
        ctx.signal.addEventListener('abort', onAbort)
        const timer = setTimeout(() => {
          killed = true
          child.kill()
        }, timeout)

        const append = (s: string) => {
          out += s
          ctx.onOutput?.(s)
        }
        child.stdout?.on('data', (d) => append(d.toString()))
        child.stderr?.on('data', (d) => append(d.toString()))

        child.on('error', (err) => {
          clearTimeout(timer)
          ctx.signal.removeEventListener('abort', onAbort)
          resolve({ ok: false, content: out, error: err.message })
        })
        child.on('close', (code) => {
          clearTimeout(timer)
          ctx.signal.removeEventListener('abort', onAbort)
          const { text, truncated } = truncate(out, 60_000)
          const body = (text || '(no output)') + (truncated ? '\n[... output truncated ...]' : '')
          const suffix = killed ? '\n[command was terminated]' : ''
          resolve({
            ok: code === 0,
            content: `${body}\n[exit code ${code}]${suffix}`,
            display: `$ ${command.slice(0, 80)} → exit ${code}`
          })
        })
      })
    }
  }
]
