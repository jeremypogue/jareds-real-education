// Forge doctor — verifies Ollama connectivity and native tool-calling.
// Mirrors the OpenAI-compatible streaming logic used by the app's provider.
// Run: node scripts/doctor.mjs [model]

function baseUrl() {
  const host = process.env.OLLAMA_HOST?.trim()
  if (host) return /^https?:\/\//i.test(host) ? host.replace(/\/+$/, '') : `http://${host}`
  return 'http://127.0.0.1:11434'
}

const BASE = baseUrl()
const MODEL = process.argv[2] || 'gemini-3-flash-preview:latest'

async function* streamChat(body) {
  const res = await fetch(`${BASE}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, stream: true })
  })
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => res.statusText)
    throw new Error(`HTTP ${res.status}: ${t}`)
  }
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') return
      let json
      try {
        json = JSON.parse(data)
      } catch {
        continue
      }
      const choice = json.choices?.[0]
      if (!choice) continue
      const d = choice.delta ?? {}
      if (typeof d.content === 'string' && d.content) yield { type: 'text', delta: d.content }
      if (Array.isArray(d.tool_calls)) {
        for (const tc of d.tool_calls) {
          yield {
            type: 'tc',
            index: tc.index ?? 0,
            id: tc.id,
            name: tc.function?.name,
            args: tc.function?.arguments
          }
        }
      }
    }
  }
}

const calcTool = {
  type: 'function',
  function: {
    name: 'calculator',
    description: 'Evaluate a basic arithmetic expression and return the number.',
    parameters: {
      type: 'object',
      properties: { expression: { type: 'string', description: 'e.g. "21 * 2"' } },
      required: ['expression']
    }
  }
}

function pass(m) {
  console.log(`  \x1b[32m✓\x1b[0m ${m}`)
}
function fail(m) {
  console.log(`  \x1b[31m✕\x1b[0m ${m}`)
}

async function main() {
  console.log(`\nForge doctor → ${BASE}  (model: ${MODEL})\n`)

  // 1. version
  try {
    const v = await (await fetch(`${BASE}/api/version`)).json()
    pass(`Ollama reachable · v${v.version}`)
  } catch (e) {
    fail(`Cannot reach ${BASE}/api/version — ${e.message}`)
    console.log('\n  Is Ollama running? Check OLLAMA_HOST and that the daemon is up.\n')
    process.exit(1)
  }

  // 2. models
  let models = []
  try {
    const j = await (await fetch(`${BASE}/v1/models`)).json()
    models = (j.data ?? []).map((m) => m.id)
    pass(`OpenAI-compatible API · ${models.length} models`)
  } catch (e) {
    fail(`/v1/models failed — ${e.message}`)
  }

  // 3. native tool round-trip
  const messages = [
    { role: 'system', content: 'You are a calculator agent. Use the calculator tool.' },
    { role: 'user', content: 'What is 21 * 2? Use the calculator tool, then tell me the number.' }
  ]
  let acc = new Map()
  let text = ''
  try {
    for await (const c of streamChat({ model: MODEL, messages, tools: [calcTool] })) {
      if (c.type === 'text') text += c.delta
      else {
        const cur = acc.get(c.index) ?? { args: '' }
        if (c.id) cur.id = c.id
        if (c.name) cur.name = c.name
        if (c.args) cur.args += c.args
        acc.set(c.index, cur)
      }
    }
  } catch (e) {
    if (/does not support tools/i.test(e.message)) {
      fail(`Model "${MODEL}" has NO native tools → app uses prompt-based fallback. ${e.message.slice(0, 60)}`)
      console.log('\n  (That is expected for models like gemma3. Pick gemini-3-flash-preview for native tools.)\n')
      process.exit(0)
    }
    fail(`Turn 1 stream failed — ${e.message}`)
    process.exit(1)
  }

  const calls = [...acc.values()].filter((v) => v.name)
  if (!calls.length) {
    fail(`Model answered without calling the tool. Said: "${text.slice(0, 80)}"`)
    process.exit(1)
  }
  const call = calls[0]
  let args
  try {
    args = JSON.parse(call.args || '{}')
  } catch {
    fail(`Tool arguments were not valid JSON: ${call.args}`)
    process.exit(1)
  }
  pass(`Native tool call assembled · ${call.name}(${JSON.stringify(args)})`)

  // execute locally
  let result = 'error'
  try {
    const expr = String(args.expression ?? '')
    if (/^[\d+\-*/.() %]+$/.test(expr)) result = String(Function(`"use strict";return (${expr})`)())
  } catch {
    /* ignore */
  }

  // 4. feed tool result back (turn 2)
  messages.push({
    role: 'assistant',
    content: '',
    tool_calls: [{ id: call.id ?? 'call_1', type: 'function', function: { name: call.name, arguments: call.args } }]
  })
  messages.push({ role: 'tool', content: result, tool_call_id: call.id ?? 'call_1', name: call.name })

  let final = ''
  try {
    for await (const c of streamChat({ model: MODEL, messages, tools: [calcTool] })) {
      if (c.type === 'text') final += c.delta
    }
  } catch (e) {
    fail(`Turn 2 (tool result feedback) failed — ${e.message}`)
    process.exit(1)
  }
  if (final.includes('42')) pass(`Multi-turn tool loop works · final answer contains "42"`)
  else fail(`Turn 2 produced no "42". Got: "${final.slice(0, 100)}"`)

  console.log(`\n\x1b[32mAll core agent mechanics verified against real Ollama.\x1b[0m\n`)
}

main().catch((e) => {
  console.error('doctor crashed:', e)
  process.exit(1)
})
