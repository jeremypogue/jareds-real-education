import { randomUUID } from 'crypto'
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { runAgent } from './agent/engine'
import { providerById } from './agent/providers'
import { toolInfos } from './agent/tools/registry'
import { loadSettings, updateSettings } from './config/settings'
import {
  createSession,
  deleteSession,
  deriveTitle,
  getSession,
  listSessions,
  renameSession,
  saveSession,
  setSessionWorkspace
} from './session/store'
import { AgentEventChannel, Channels } from '../shared/ipc'
import type { AgentEvent, ApprovalDecision, ProviderId, ToolCall } from '../shared/types'

interface ActiveRun {
  controller: AbortController
}

const activeRuns = new Map<string, ActiveRun>()
const pendingApprovals = new Map<string, { resolve: (d: ApprovalDecision) => void; runId: string }>()

let mainWindow: BrowserWindow | null = null

export function setMainWindow(w: BrowserWindow): void {
  mainWindow = w
}

function emit(e: AgentEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(AgentEventChannel, e)
  }
}

/** Resolve all dangling approvals for a run as a denial (on abort/end). */
function clearApprovals(runId: string): void {
  for (const [rid, p] of pendingApprovals) {
    if (p.runId === runId) {
      p.resolve('deny')
      pendingApprovals.delete(rid)
    }
  }
}

export function registerIpc(): void {
  // ---- settings & tools ----
  ipcMain.handle(Channels.settingsGet, () => loadSettings())
  ipcMain.handle(Channels.settingsUpdate, (_e, patch) => updateSettings(patch))
  ipcMain.handle(Channels.toolsList, () => toolInfos())

  // ---- sessions ----
  ipcMain.handle(Channels.sessionList, () => listSessions())
  ipcMain.handle(Channels.sessionGet, (_e, id: string) => getSession(id))
  ipcMain.handle(Channels.sessionCreate, async (_e, workspace: string | null) => {
    const s = await loadSettings()
    return createSession(workspace ?? s.workspace, s.providers[s.provider].model)
  })
  ipcMain.handle(Channels.sessionDelete, (_e, id: string) => deleteSession(id))
  ipcMain.handle(Channels.sessionRename, (_e, id: string, title: string) => renameSession(id, title))
  ipcMain.handle(Channels.sessionSetWorkspace, async (_e, id: string, workspace: string | null) => {
    const s = await setSessionWorkspace(id, workspace)
    if (workspace) await updateSettings({ workspace }) // remember as the default
    return s
  })

  // ---- workspace picker ----
  ipcMain.handle(Channels.workspacePick, async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Choose a workspace folder'
    })
    if (res.canceled || !res.filePaths.length) return null
    return res.filePaths[0]
  })

  // ---- providers ----
  ipcMain.handle(Channels.providerModels, async (_e, id: ProviderId) => {
    const s = await loadSettings()
    return providerById(s, id)
      .listModels()
      .catch(() => [])
  })
  ipcMain.handle(Channels.providerTest, async (_e, id: ProviderId) => {
    const s = await loadSettings()
    return providerById(s, id).test()
  })

  // ---- agent run lifecycle ----
  ipcMain.handle(Channels.agentSend, async (_e, sessionId: string, text: string) => {
    const settings = await loadSettings()
    const session = await getSession(sessionId)
    if (!session) throw new Error('Session not found')

    const firstUser = !session.messages.some((m) => m.role === 'user')
    session.messages.push({ id: randomUUID(), role: 'user', content: text, createdAt: Date.now() })
    if (firstUser) session.title = deriveTitle(text)
    session.updatedAt = Date.now()
    await saveSession(session)
    if (firstUser) emit({ type: 'title', sessionId, title: session.title })

    const runId = randomUUID()
    const controller = new AbortController()
    activeRuns.set(runId, { controller })

    const requestApproval = (toolCall: ToolCall, risk: string): Promise<ApprovalDecision> =>
      new Promise<ApprovalDecision>((resolve) => {
        const requestId = randomUUID()
        pendingApprovals.set(requestId, { resolve, runId })
        emit({ type: 'approval-request', runId, requestId, toolCall, risk })
      })

    // Fire-and-forget: progress streams to the renderer via `emit`.
    void runAgent({
      runId,
      session,
      settings,
      emit,
      requestApproval,
      saveSession,
      signal: controller.signal
    })
      .catch((err) =>
        emit({ type: 'run-end', runId, reason: 'error', error: err?.message ?? String(err) })
      )
      .finally(() => {
        activeRuns.delete(runId)
        clearApprovals(runId)
      })

    return runId
  })

  ipcMain.handle(Channels.agentAbort, (_e, runId: string) => {
    activeRuns.get(runId)?.controller.abort()
    clearApprovals(runId)
  })

  ipcMain.handle(Channels.agentApprove, (_e, requestId: string, decision: ApprovalDecision) => {
    const p = pendingApprovals.get(requestId)
    if (p) {
      p.resolve(decision)
      pendingApprovals.delete(requestId)
    }
  })

  // ---- misc ----
  ipcMain.handle(Channels.openExternal, (_e, url: string) => shell.openExternal(url))
}
