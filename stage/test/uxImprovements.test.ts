// Regression & unit tests for Phase 1–3 UX/usability improvements.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PROVIDERS } from '../src/brains/providers'
import { REALTIME_VOICES } from '../src/realtime/connection'
import { checklist, type CheckContext } from '../src/shell/checks'
import { classifyDrop } from '../src/shell/dropKind'
import { readLiveSetup } from '../src/shell/liveSetup'
import { settingsIndexFor } from '../src/shell/settingsIndex'
import type { EngineChoice } from '../src/brains/select'

test('preset text model providers carry a defaultModel while ollama/custom stay blank', () => {
  for (const id of ['qwen', 'openai', 'deepseek', 'kimi', 'zhipu', 'siliconflow', 'openrouter']) {
    const p = PROVIDERS.find((x) => x.id === id)
    assert.ok(p?.defaultModel && p.defaultModel.length > 0, `${id} should define a defaultModel`)
  }
  assert.equal(PROVIDERS.find((x) => x.id === 'ollama')?.defaultModel, undefined)
  assert.equal(PROVIDERS.find((x) => x.id === 'custom')?.defaultModel, undefined)
})

test('classifyDrop routes project, model, zip, json, image, and unknown files', () => {
  assert.equal(classifyDrop({ name: 'demo.livstage' }), 'project')
  assert.equal(classifyDrop({ name: 'nana.LIVLIV' }), 'model')
  assert.equal(classifyDrop({ name: 'avatar.vrm' }), 'model')
  assert.equal(classifyDrop({ name: 'pack.zip' }), 'zip')
  assert.equal(classifyDrop({ name: 'card.json' }), 'json')
  assert.equal(classifyDrop({ name: 'iru.png', type: 'image/png' }), 'image')
  assert.equal(classifyDrop({ name: 'bg.webp' }), 'image')
  assert.equal(classifyDrop({ name: 'photo', type: 'image/jpeg' }), 'image')
  assert.equal(classifyDrop({ name: 'notes.txt', type: 'text/plain' }), 'unknown')
})

test('readLiveSetup restores valid saved limits and ignores invalid or malformed values', () => {
  assert.deepEqual(readLiveSetup(null), { minutes: 30, maxGenerations: 100, warmupSeconds: null })
  assert.deepEqual(readLiveSetup('{bad json'), { minutes: 30, maxGenerations: 100, warmupSeconds: null })
  assert.deepEqual(readLiveSetup(JSON.stringify({ minutes: 60, maxGenerations: 42, warmupSeconds: 120 })), { minutes: 60, maxGenerations: 42, warmupSeconds: 120 })
  assert.deepEqual(readLiveSetup(JSON.stringify({ minutes: 999, maxGenerations: 0, warmupSeconds: 45 })), { minutes: 30, maxGenerations: 100, warmupSeconds: null })
  assert.deepEqual(readLiveSetup(JSON.stringify({ minutes: 15, maxGenerations: 250, warmupSeconds: 0 })), { minutes: 15, maxGenerations: 250, warmupSeconds: 0 })
})

test('realtime voice presets exist for both openai and qwen providers', () => {
  assert.ok(REALTIME_VOICES.openai.includes('marin') && REALTIME_VOICES.openai.length >= 5)
  assert.ok(REALTIME_VOICES.qwen.includes('Tina') && REALTIME_VOICES.qwen.length >= 3)
})

test('perform checklist reflects active microphone accurately', () => {
  const standard: EngineChoice = { engine: 'standard', reason: 'web' } as EngineChoice
  const base: CheckContext = {
    model: 'qwen-flash', ai: [], face: { name: 'Me', tracking: true, calibrated: true },
    partner: false, hear: false, microphone: false,
    phone: { here: false, on: false }, twitch: { status: 'off', rooms: '' },
    game: { here: false, engine: standard, reason: '网页版' }, realtime: { ready: false, provider: '' },
  }
  assert.equal(checklist('perform', base).find((c) => c.id === 'microphone')?.state, 'optional')
  assert.equal(checklist('perform', { ...base, microphone: true }).find((c) => c.id === 'microphone')?.state, 'ok')
})

test('settingsIndexFor hides desktop-only stubs on web hosts and keeps all entries on desktop', () => {
  const site = settingsIndexFor({ shell: false, globalHotkeys: false, points: true }).map((e) => e.label)
  assert.equal(site.includes('全局热键'), false)
  assert.equal(site.includes('手机与网络追踪'), false)
  assert.equal(site.includes('控制接口'), false)
  assert.equal(site.includes('Neuro 游戏'), false)
  assert.equal(site.includes('用 livliv.ai'), true)
  const selfhosted = settingsIndexFor({ shell: false, globalHotkeys: false, points: false }).map((e) => e.label)
  assert.equal(selfhosted.includes('用 livliv.ai'), false)
  assert.equal(selfhosted.includes('全局热键'), false)
  const desktop = settingsIndexFor({ shell: true, globalHotkeys: true, points: true }).map((e) => e.label)
  assert.equal(desktop.includes('全局热键'), true)
  assert.equal(desktop.includes('手机与网络追踪'), true)
  assert.equal(desktop.includes('控制接口'), true)
  assert.equal(desktop.includes('Neuro 游戏'), true)
})
