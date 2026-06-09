import { contextBridge, ipcRenderer } from 'electron'
import { AgentEventChannel, Channels, type ForgeAPI } from '../shared/ipc'
import type { AgentEvent } from '../shared/types'

const api: ForgeAPI = {
  settings: {
    get: () => ipcRenderer.invoke(Channels.settingsGet),
    update: (patch) => ipcRenderer.invoke(Channels.settingsUpdate, patch)
  },
  tools: {
    list: () => ipcRenderer.invoke(Channels.toolsList)
  },
  sessions: {
    list: () => ipcRenderer.invoke(Channels.sessionList),
    get: (id) => ipcRenderer.invoke(Channels.sessionGet, id),
    create: (workspace) => ipcRenderer.invoke(Channels.sessionCreate, workspace),
    remove: (id) => ipcRenderer.invoke(Channels.sessionDelete, id),
    rename: (id, title) => ipcRenderer.invoke(Channels.sessionRename, id, title),
    setWorkspace: (id, workspace) =>
      ipcRenderer.invoke(Channels.sessionSetWorkspace, id, workspace)
  },
  workspace: {
    pick: () => ipcRenderer.invoke(Channels.workspacePick)
  },
  provider: {
    models: (p) => ipcRenderer.invoke(Channels.providerModels, p),
    test: (p) => ipcRenderer.invoke(Channels.providerTest, p)
  },
  agent: {
    send: (sessionId, text) => ipcRenderer.invoke(Channels.agentSend, sessionId, text),
    abort: (runId) => ipcRenderer.invoke(Channels.agentAbort, runId),
    approve: (requestId, decision) =>
      ipcRenderer.invoke(Channels.agentApprove, requestId, decision),
    onEvent: (cb: (e: AgentEvent) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, payload: AgentEvent) => cb(payload)
      ipcRenderer.on(AgentEventChannel, listener)
      return () => ipcRenderer.removeListener(AgentEventChannel, listener)
    }
  },
  openExternal: (url) => ipcRenderer.invoke(Channels.openExternal, url)
}

contextBridge.exposeInMainWorld('forge', api)
