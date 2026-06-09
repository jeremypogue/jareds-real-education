# ⚒ Forge

A UI-driven, **local-first coding agent** you build tools with — a desktop app with
feature parity to the core of Claude Code / Codex: an agentic loop, file editing,
shell execution, search, streaming, and a permission system. Powered by **Ollama**
by default, with a pluggable provider seam (OpenAI works today; Anthropic is a
documented stub).

Built with **Electron + React + TypeScript**.

---

## Quick start

```bash
npm install
npm run doctor      # verify Ollama connectivity + tool-calling (optional but recommended)
npm run dev         # run with hot-reload (development)
# or
npm run build && npm start   # run the built app
```

On first launch: pick a **workspace folder** (📁 top-left). Every file and shell
operation is confined to that folder.

### Requirements

- **Node 18+** (built/tested on Node 24)
- **[Ollama](https://ollama.com)** running, with at least one **tool-capable** model
  (e.g. `gemini-3-flash-preview`, `qwen2.5-coder`, `llama3.1`). Models without native
  tools (e.g. `gemma3`) still work via an automatic prompt-based fallback.

### Ollama host

Forge reads `OLLAMA_HOST` to find the server (this machine binds to a LAN IP, not
loopback). You can override the base URL anytime in **Settings → Provider**. The
default is `http://127.0.0.1:11434` when `OLLAMA_HOST` is unset.

```powershell
# verify what the app will use
node scripts/doctor.mjs                       # uses $OLLAMA_HOST
node scripts/doctor.mjs gemma3:latest         # test a specific model
```

---

## What it does

- **Agentic loop** — the model plans, calls tools, observes results, and repeats
  until it produces a final answer (capped by *Max steps* in Settings).
- **Tools** (all confined to the workspace):
  | tool | mutating | default |
  |------|----------|---------|
  | `read_file`, `list_dir`, `glob`, `grep` | no | allow |
  | `write_file`, `edit_file`, `run_shell` | yes | **ask** |
  | `http_fetch` | network | **ask** |
- **Permissions** — “ask” pops an in-app approval (allow once / always / deny);
  “always” is remembered. Configure per-tool in **Settings → Tool permissions**.
- **Streaming** — assistant text and live `run_shell` output stream into the UI;
  tool calls render as collapsible cards (arguments + result).
- **Sessions** — persisted to disk; switch/delete from the sidebar.
- **Native + fallback tool-calling** — uses the model's native function-calling
  when available; if the model returns *“does not support tools”*, Forge transparently
  switches that model to a prompt-based JSON tool protocol.

---

## Architecture

```
src/
  shared/         types + the typed IPC contract (main ⇄ renderer)
  main/           Electron main process (Node)
    config/       settings (reads OLLAMA_HOST), persistence
    agent/
      providers/  OpenAI-compatible (Ollama/OpenAI) + Anthropic stub
      tools/      fs, search, shell, http  +  registry  +  workspace path-guard
      prompt.ts   system prompt (native + prompt-tool modes)
      engine.ts   the streaming agentic loop
    session/      JSON session store
    ipc.ts        IPC handlers + run lifecycle (approvals, abort)
    index.ts      app/window bootstrap
  preload/        contextBridge → window.forge
  renderer/       React UI (zustand store + components)
scripts/doctor.mjs   connectivity / tool-calling diagnostic
```

Data (settings + sessions) lives in Electron's `userData` folder:
`%APPDATA%/forge/` on Windows.

---

## Extending it — this is the point

**Add a tool.** Create a `ToolDef[]` (see `src/main/agent/tools/fs.ts`) and spread it
into the array in `src/main/agent/tools/registry.ts`. It's automatically exposed to the
model, the permission system, and the Settings UI. Example shape:

```ts
export const myTools: ToolDef[] = [{
  name: 'my_tool',
  description: 'What it does (the model reads this).',
  parameters: { type: 'object', properties: { x: { type: 'string' } }, required: ['x'] },
  mutating: true,
  defaultPolicy: 'ask',
  risk: (a) => `Do the thing with ${a.x}`,
  async run(args, ctx) {
    // ctx.workspace, ctx.signal (abort), ctx.onOutput(delta) for streaming
    return { ok: true, content: 'result text the model sees', display: 'one-line UI summary' }
  }
}]
```

**Add a provider.** Implement the `Provider` interface
(`src/main/agent/providers/types.ts`) and register it in `providers/index.ts`. OpenAI
already works — set the OpenAI provider in Settings and add your key. Anthropic's
`chat()` is the documented place to translate the Messages API (see `anthropic.ts`).

**MCP servers** (roadmap) — the tool registry is the natural attach point to expose
MCP tools (your Fusion 360 / Snapmaker / CNC servers) as agent tools.

---

## Roadmap (wired-for, not yet built)

- MCP client → drop in external tool servers
- Git diff panel + per-edit diff review
- Slash commands / saved prompts
- Sub-agents (spawn focused child runs)
- Real Anthropic streaming adapter
- Conversation summarization for long sessions

---

## Verified

- Builds clean (`tsc` zero errors, `electron-vite build`).
- `npm run doctor` passes against Ollama `gemini-3-flash-preview`: streaming, native
  tool-call assembly, and the multi-turn tool-result loop all work end-to-end.
- App boots in Electron.

GUI interactions (clicking through a real task) are yours to drive — launch it and try
one of the starter prompts on the welcome screen.
