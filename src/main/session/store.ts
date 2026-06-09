import { randomUUID } from 'crypto'
import { app } from 'electron'
import { promises as fs } from 'fs'
import path from 'path'
import type { Session, SessionMeta } from '../../shared/types'

function sessionsDir(): string {
  return path.join(app.getPath('userData'), 'sessions')
}

function sessionFile(id: string): string {
  return path.join(sessionsDir(), `${id}.json`)
}

export async function saveSession(s: Session): Promise<void> {
  await fs.mkdir(sessionsDir(), { recursive: true })
  await fs.writeFile(sessionFile(s.id), JSON.stringify(s, null, 2), 'utf8')
}

export async function getSession(id: string): Promise<Session | null> {
  try {
    return JSON.parse(await fs.readFile(sessionFile(id), 'utf8')) as Session
  } catch {
    return null
  }
}

export async function listSessions(): Promise<SessionMeta[]> {
  try {
    await fs.mkdir(sessionsDir(), { recursive: true })
    const files = await fs.readdir(sessionsDir())
    const metas: SessionMeta[] = []
    for (const f of files) {
      if (!f.endsWith('.json')) continue
      try {
        const s = JSON.parse(await fs.readFile(path.join(sessionsDir(), f), 'utf8')) as Session
        metas.push({
          id: s.id,
          title: s.title,
          workspace: s.workspace,
          updatedAt: s.updatedAt,
          messageCount: s.messages.length
        })
      } catch {
        /* skip corrupt file */
      }
    }
    return metas.sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

export async function createSession(workspace: string | null, model: string): Promise<Session> {
  const t = Date.now()
  const s: Session = {
    id: randomUUID(),
    title: 'New chat',
    workspace,
    model,
    messages: [],
    createdAt: t,
    updatedAt: t
  }
  await saveSession(s)
  return s
}

export async function deleteSession(id: string): Promise<void> {
  try {
    await fs.unlink(sessionFile(id))
  } catch {
    /* already gone */
  }
}

export async function renameSession(id: string, title: string): Promise<void> {
  const s = await getSession(id)
  if (!s) return
  s.title = title
  s.updatedAt = Date.now()
  await saveSession(s)
}

export async function setSessionWorkspace(id: string, workspace: string | null): Promise<Session | null> {
  const s = await getSession(id)
  if (!s) return null
  s.workspace = workspace
  s.updatedAt = Date.now()
  await saveSession(s)
  return s
}

/** Derive a short title from the first user message. */
export function deriveTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return 'New chat'
  return clean.length > 48 ? clean.slice(0, 48) + '…' : clean
}
