import { create } from 'zustand'
import type {
  AgentEvent,
  ApprovalDecision,
  ChatMessage,
  SessionMeta,
  Settings,
  ToolCall,
  ToolInfo
} from '../shared/types'

export interface ApprovalReq {
  requestId: string
  toolCall: ToolCall
  risk: string
}

export interface Notice {
  id: string
  level: 'info' | 'warn' | 'error'
  text: string
}

interface State {
  ready: boolean
  settings: Settings | null
  tools: ToolInfo[]
  sessions: SessionMeta[]
  currentId: string | null
  workspace: string | null
  messages: ChatMessage[]
  liveOutputs: Record<string, string>
  approvals: ApprovalReq[]
  notices: Notice[]
  running: boolean
  runId: string | null
  settingsOpen: boolean

  init: () => Promise<void>
  refreshSessions: () => Promise<void>
  newSession: () => Promise<void>
  openSession: (id: string) => Promise<void>
  removeSession: (id: string) => Promise<void>
  send: (text: string) => Promise<void>
  abort: () => Promise<void>
  approve: (requestId: string, decision: ApprovalDecision) => Promise<void>
  pickWorkspace: () => Promise<void>
  setModel: (model: string) => Promise<void>
  saveSettings: (patch: Partial<Settings>) => Promise<void>
  toggleSettings: (open?: boolean) => void
  dismissNotice: (id: string) => void
  handleEvent: (e: AgentEvent) => void
}

const uid = (): string =>
  globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)

function currentModel(settings: Settings | null): string {
  if (!settings) return ''
  return settings.providers[settings.provider]?.model ?? ''
}

export const useStore = create<State>((set, get) => ({
  ready: false,
  settings: null,
  tools: [],
  sessions: [],
  currentId: null,
  workspace: null,
  messages: [],
  liveOutputs: {},
  approvals: [],
  notices: [],
  running: false,
  runId: null,
  settingsOpen: false,

  init: async () => {
    const settings = await window.forge.settings.get()
    const tools = await window.forge.tools.list()
    let sessions = await window.forge.sessions.list()

    window.forge.agent.onEvent((e) => get().handleEvent(e))

    if (sessions.length === 0) {
      const s = await window.forge.sessions.create(settings.workspace)
      sessions = await window.forge.sessions.list()
      set({ settings, tools, sessions, ready: true })
      await get().openSession(s.id)
      return
    }
    set({ settings, tools, sessions, ready: true })
    await get().openSession(sessions[0].id)
  },

  refreshSessions: async () => {
    set({ sessions: await window.forge.sessions.list() })
  },

  newSession: async () => {
    const { settings, workspace } = get()
    const s = await window.forge.sessions.create(workspace ?? settings?.workspace ?? null)
    await get().refreshSessions()
    await get().openSession(s.id)
  },

  openSession: async (id) => {
    const session = await window.forge.sessions.get(id)
    if (!session) return
    set({
      currentId: id,
      messages: session.messages,
      workspace: session.workspace,
      liveOutputs: {},
      approvals: [],
      running: false,
      runId: null
    })
  },

  removeSession: async (id) => {
    await window.forge.sessions.remove(id)
    await get().refreshSessions()
    const { sessions, currentId } = get()
    if (currentId === id) {
      if (sessions.length) await get().openSession(sessions[0].id)
      else await get().newSession()
    }
  },

  send: async (text) => {
    const { currentId } = get()
    if (!currentId || !text.trim()) return
    const userMsg: ChatMessage = {
      id: uid(),
      role: 'user',
      content: text,
      createdAt: Date.now()
    }
    set((s) => ({ messages: [...s.messages, userMsg], running: true }))
    try {
      const runId = await window.forge.agent.send(currentId, text)
      set({ runId })
    } catch (err: any) {
      set((s) => ({
        running: false,
        notices: [...s.notices, { id: uid(), level: 'error', text: err?.message ?? String(err) }]
      }))
    }
  },

  abort: async () => {
    const { runId } = get()
    if (runId) await window.forge.agent.abort(runId)
  },

  approve: async (requestId, decision) => {
    await window.forge.agent.approve(requestId, decision)
    set((s) => ({ approvals: s.approvals.filter((a) => a.requestId !== requestId) }))
  },

  pickWorkspace: async () => {
    const dir = await window.forge.workspace.pick()
    if (!dir) return
    const { currentId } = get()
    if (currentId) await window.forge.sessions.setWorkspace(currentId, dir)
    set({ workspace: dir })
    await get().refreshSessions()
    const settings = await window.forge.settings.get()
    set({ settings })
  },

  setModel: async (model) => {
    const { settings } = get()
    if (!settings) return
    const provider = settings.provider
    const next = await window.forge.settings.update({
      providers: { [provider]: { ...settings.providers[provider], model } } as any
    })
    set({ settings: next })
  },

  saveSettings: async (patch) => {
    const next = await window.forge.settings.update(patch)
    set({ settings: next })
  },

  toggleSettings: (open) =>
    set((s) => ({ settingsOpen: open ?? !s.settingsOpen })),

  dismissNotice: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),

  handleEvent: (e) => {
    switch (e.type) {
      case 'run-start':
        set({ running: true, runId: e.runId })
        break
      case 'assistant-delta':
        set((s) => {
          const idx = s.messages.findIndex((m) => m.id === e.messageId)
          if (idx >= 0) {
            const messages = s.messages.slice()
            messages[idx] = { ...messages[idx], content: messages[idx].content + e.delta }
            return { messages }
          }
          return {
            messages: [
              ...s.messages,
              {
                id: e.messageId,
                role: 'assistant',
                content: e.delta,
                pending: true,
                createdAt: Date.now()
              }
            ]
          }
        })
        break
      case 'assistant-message':
        set((s) => {
          const idx = s.messages.findIndex((m) => m.id === e.message.id)
          const messages = s.messages.slice()
          if (idx >= 0) messages[idx] = { ...e.message, pending: false }
          else messages.push({ ...e.message, pending: false })
          return { messages }
        })
        break
      case 'tool-start':
        set((s) => ({ liveOutputs: { ...s.liveOutputs, [e.toolCall.id]: '' } }))
        break
      case 'tool-delta':
        set((s) => ({
          liveOutputs: {
            ...s.liveOutputs,
            [e.toolCallId]: (s.liveOutputs[e.toolCallId] ?? '') + e.delta
          }
        }))
        break
      case 'tool-result':
        set((s) => {
          const liveOutputs = { ...s.liveOutputs }
          delete liveOutputs[e.result.toolCallId]
          return { messages: [...s.messages, { ...e.message, pending: false }], liveOutputs }
        })
        break
      case 'approval-request':
        set((s) => ({
          approvals: [...s.approvals, { requestId: e.requestId, toolCall: e.toolCall, risk: e.risk }]
        }))
        break
      case 'notice':
        set((s) => ({ notices: [...s.notices, { id: uid(), level: e.level, text: e.text }] }))
        break
      case 'title':
        set((s) => ({
          sessions: s.sessions.map((m) => (m.id === e.sessionId ? { ...m, title: e.title } : m))
        }))
        break
      case 'run-end':
        set((s) => ({
          running: false,
          runId: null,
          messages: s.messages.map((m) => (m.pending ? { ...m, pending: false } : m)),
          notices:
            e.reason === 'error'
              ? [...s.notices, { id: uid(), level: 'error', text: e.error ?? 'Run failed' }]
              : s.notices
        }))
        void get().refreshSessions()
        break
    }
  }
}))
