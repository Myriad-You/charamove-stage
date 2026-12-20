// An engine that streams and isn't AIRI (a pretend one, given to the session at its start): the session speaks through
// it with no model set up, a sentence a line, as they come. It remembers by itself: what it is asked carries the
// conversation's lines and no memory kept here. What you say cuts its answer off, and it is told yours is the line to
// answer; the character renamed stops the session, as on AIRI.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const FLAGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
const errors = [], asked = []
let server, browser
try {
  const port = await freePort(); server = await startVite({ port }); browser = await chromium.launch({ args: FLAGS })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await context.addInitScript(() => { localStorage.setItem('livliv-stage:locale', 'zh-Hans'); localStorage.setItem('livliv-stage:coached', '1') })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (/\/(chat\/completions|audio\/(speech|transcriptions)|say)$/.test(url.pathname)) asked.push(url.pathname)
    return ['127.0.0.1', 'localhost'].includes(url.hostname) || ['blob:', 'data:'].includes(url.protocol) ? route.continue() : route.abort()
  })
  const page = await context.newPage(); page.setDefaultTimeout(testTimeout(30000)); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' })

  // one AI character, shown by subtitles only, with a memory kept here; a model of one's own without its key
  const ids = await page.evaluate(async () => {
    const { store, emptyScene, newCharacter } = await import('/src/scene.ts'), { fromPngs } = await import('/src/library.ts')
    const { saveBrainConfig } = await import('/src/brain.ts'), { memory } = await import('/src/memory.ts')
    const canvas = new OffscreenCanvas(40, 60); canvas.getContext('2d').fillRect(0, 0, 40, 60)
    const image = await canvas.convertToBlob({ type: 'image/png' })
    window.__stage.talk.detach(); store.replace(emptyScene())
    const ids = []
    for (const name of ['Mira', 'Kai']) {
      const pick = await fromPngs({ closed: new File([image], 'closed.png'), open: new File([image], 'open.png') }, name)
      const character = newCharacter(store.get(), name, pick.model, `${name}喜欢具体的讨论。`)
      Object.assign(character, { muted: true, lines: name === 'Mira' ? 'ai' : 'me', readAloud: false })
      store.add(character); ids.push(character.id)
    }
    saveBrainConfig({ kind: 'openai', provider: 'custom', base: 'https://model.example.test/v1', key: '', model: '' })
    await memory.remember({ profileId: store.get().items.find((i) => i.id === ids[0]).profileId, scope: 'private', text: '这里记着的暗号是木瓜' })
    return ids
  })
  await page.waitForFunction((ids) => ids.every((id) => window.__stage.actors.get(id)?.status === 'ready'), ids)

  await page.evaluate(async (id) => {
    const { Run } = await import('/src/sessions/run.ts'), { handOver, runSession } = await import('/src/sessions/runner.ts'), { stageEnv } = await import('/src/sessions/env.ts')
    const { bindActor } = await import('/src/sessions/airiBinding.ts'), { castKey } = await import('/src/sessions/context.ts'), { openRecord } = await import('/src/sessions/record.ts')
    const { chatPolicy } = await import('/src/sessions/policies/chat.ts'), { set } = await import('/src/sessions/state.ts')
    const turns = window.turns = []
    const engine = {
      id: 'pretend', caps: { stream: true, vision: false, tools: false, multiCast: false, ownMemory: true },
      async *reply(request, signal) {
        const n = turns.length + 1, { lines, memories, memoryCount, summary, replyToOwner, scope } = request.context
        const turn = { speaker: request.speaker.name, lines: lines.map((l) => l.text), memories, memoryCount, summary: summary ?? null, replyToOwner, scope, cut: false }
        turns.push(turn)
        yield { text: `第${n}次，第一句。`, emotion: 'happy', action: 'none', to: null }
        // the second turn never gets to its next sentence: it waits to be cut off
        if (n === 2) await new Promise((_, reject) => signal.addEventListener('abort', () => { turn.cut = true; reject(signal.reason) }, { once: true }))
        yield { text: `第${n}次，第二句。`, emotion: 'neutral', action: 'none', to: null }
      },
    }
    const run = new Run('chat'), actor = window.__stage.store.get().items.find((i) => i.id === id)
    run.single = true; run.boundProfiles = castKey()
    handOver(run, stageEnv, engine)
    const unbind = bindActor(run, actor, '角色已切换'), until = Date.now() + 600_000
    set({ running: true, mode: 'chat', scope: 'private', sessionId: '', lines: [], generations: 0, generationLimit: 20, turns: 0, until, ended: '', error: '', needModel: false }, false)
    await openRecord(run, 'private', run.signal)
    void runSession(chatPolicy(run, stageEnv, { until, close: unbind }), run, stageEnv)
  }, ids[0])

  const state = () => page.evaluate(() => { const c = window.__stage.conversation(); return { running: c.running, needModel: !!c.needModel, error: c.error, ended: c.ended, turns: c.turns, generations: c.generations, lines: c.lines.map((l) => l.text) } })
  const waiting = (lines) => page.waitForFunction((n) => { const c = window.__stage.conversation(); return c.waitingInput && !c.speaking && !c.thinking && c.lines.length >= n }, lines)
  await waiting(2)
  const first = await state()
  assert.deepEqual([first.lines, first.needModel, first.error, first.turns, first.generations], [['第1次，第一句。', '第1次，第二句。'], false, '', 1, 1], 'no model is asked for; a sentence a line, one turn')

  // the second answer is cut off by what you say while it is made; the third answers that
  await page.evaluate(() => { window.__stage.talk.say('先说一件事') })
  await page.waitForFunction(() => window.turns.length === 2 && window.__stage.conversation().lines.some((l) => l.text === '第2次，第一句。'))
  await page.evaluate(() => { window.__stage.talk.say('记住：换一件') })
  await page.waitForFunction(() => window.turns.length === 3)
  await waiting(7)
  const turns = await page.evaluate(() => window.turns), then = await state()
  assert.deepEqual(turns.map((t) => [t.speaker, t.scope, t.replyToOwner, t.cut]), [['Mira', 'private', false, false], ['Mira', 'private', true, true], ['Mira', 'private', true, false]])
  assert.deepEqual(then.lines, ['第1次，第一句。', '第1次，第二句。', '先说一件事', '第2次，第一句。', '记住：换一件', '第3次，第一句。', '第3次，第二句。'])
  assert.deepEqual(turns[2].lines, then.lines.slice(0, 5), 'it is given the conversation')
  for (const t of turns) assert.deepEqual([t.memories, t.memoryCount, t.summary], [[], 0, null], 'and no memory kept here')

  // 记住…: it was given the line; nothing is written here besides what was
  assert.deepEqual(await page.evaluate(async (id) => {
    const profile = window.__stage.store.get().items.find((i) => i.id === id).profileId
    return (await window.__stage.memory.context([profile], 'private')).memories.map((m) => m.text)
  }, ids[0]), ['这里记着的暗号是木瓜'])

  // the character renamed: the session was with the one it was
  await page.evaluate((id) => window.__stage.store.patch(id, { name: 'Mina' }), ids[0])
  await page.waitForFunction(() => !window.__stage.conversation().running)
  assert.equal((await state()).ended, '角色已切换')
  assert.deepEqual(asked, [], 'no model or voice service was asked')
  assert.deepEqual(errors, [])
  console.log('An engine that streams: no model asked for, a sentence a line, no memory kept here carried, cut off by your words, stopped by a rename')
} finally { await browser?.close(); server?.kill('SIGTERM') }
