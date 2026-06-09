// ===========================================================================
// IPC contract: channel names + the typed API surface exposed on
// `window.forge` by the preload bridge. Both main and renderer import this.
// ===========================================================================

import type {
  AgentEvent,
  ApprovalDecision,
  ProviderId,
  ProviderTestResult,
  Session,
  SessionMeta,
  Settings,
  ToolInfo
} from './types'

/** invoke (request/response) channels. */
export const Channels = {
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  toolsList: 'tools:list',
  sessionList: 'session:list',
  sessionGet: 'session:get',
  sessionCreate: 'session:create',
  sessionDelete: 'session:delete',
  sessionRename: 'session:rename',
  sessionSetWorkspace: 'session:setWorkspace',
  workspacePick: 'workspace:pick',
  providerModels: 'provider:models',
  providerTest: 'provider:test',
  agentSend: 'agent:send',
  agentAbort: 'agent:abort',
  agentApprove: 'agent:approve',
  openExternal: 'shell:openExternal'
} as const

/** Push channel: main -> renderer. */
export const AgentEventChannel = 'agent:event'

/** The API the preload bridge exposes to the renderer as `window.forge`. */
export interface ForgeAPI {
  settings: {
    get(): Promise<Settings>
    update(patch: Partial<Settings>): Promise<Settings>
  }
  tools: {
    list(): Promise<ToolInfo[]>
  }
  sessions: {
    list(): Promise<SessionMeta[]>
    get(id: string): Promise<Session | null>
    create(workspace: string | null): Promise<Session>
    remove(id: string): Promise<void>
    rename(id: string, title: string): Promise<void>
    setWorkspace(id: string, workspace: string | null): Promise<Session | null>
  }
  workspace: {
    pick(): Promise<string | null>
  }
  provider: {
    models(providerId: ProviderId): Promise<string[]>
    test(providerId: ProviderId): Promise<ProviderTestResult>
  }
  agent: {
    send(sessionId: string, text: string): Promise<string> // returns runId
    abort(runId: string): Promise<void>
    approve(requestId: string, decision: ApprovalDecision): Promise<void>
    onEvent(cb: (e: AgentEvent) => void): () => void // returns unsubscribe
  }
  openExternal(url: string): Promise<void>
}
