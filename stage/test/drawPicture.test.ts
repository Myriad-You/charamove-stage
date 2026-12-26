import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ModelConfig } from '../src/brain'
import { drawnBox, drawPicture, pictureKeys, pictureService, type Net } from '../src/drawPicture'

const config = (provider: string, base: string): ModelConfig => ({ kind: 'openai', provider, base, key: 'secret', model: 'm' })
let net: Net
type Call = { url: string; key: string | null; body: any }  // eslint-disable-line @typescript-eslint/no-explicit-any
function answers(...list: (() => Response)[]) {
  const calls: Call[] = []
  net = { send: async (url, init) => { calls.push({ url, key: new Headers(init.headers).get('authorization'), body: init.body ? JSON.parse(String(init.body)) : null }); return list.shift()!() }, failed: async (r) => new Error(`refused ${r.status}`) }
  return calls
}
const draw = (c: ModelConfig, what: 'background' | 'sticker' = 'background', upright = false, more: { like?: string; model?: string } = {}) => drawPicture(c, { model: pictureService(c)!.models[0], prompt: 'p', what, upright, ...more }, new AbortController().signal, net)
const inline = () => Response.json({ data: [{ b64_json: btoa('png') }] }), linked = () => Response.json({ data: [{ url: 'https://files.example/a.png' }] }), file = () => new Response('png', { headers: { 'content-type': 'image/jpeg' } })

test('only services whose interface is known, and only with a key', () => {
  for (const id of ['openai', 'openrouter', 'zhipu', 'qwen']) assert.ok(pictureService(config(id, 'https://x/v1')))
  for (const c of [null, config('deepseek', 'https://x'), config('constructor', 'https://x'), { ...config('openai', 'https://x'), key: '' }]) assert.equal(pictureService(c), null)
})

test('on livliv.ai, whose pages may not fetch a picture from Bailian\'s storage, Bailian draws nothing', () => {
  const qwen = config('qwen', 'https://dashscope.aliyuncs.com/compatible-mode/v1')
  assert.equal(pictureService(qwen, 'site'), null)
  for (const host of ['desktop', 'selfhosted'] as const) assert.ok(pictureService(qwen, host))
  for (const id of ['openai', 'openrouter']) assert.ok(pictureService(config(id, 'https://x/v1'), 'site'))
  assert.doesNotMatch(pictureKeys('site'), /智谱/); assert.match(pictureKeys('site'), /桌面版/); assert.match(pictureKeys('desktop'), /智谱或阿里云百炼/)
})

test('each service asked in its own way, for the stage\'s shape', async () => {
  let calls = answers(inline, inline)
  assert.equal(await (await draw(config('openai', 'https://api.openai.com/v1/'), 'sticker')).text(), 'png'); await draw(config('openrouter', 'https://openrouter.ai/api/v1'), 'background', true)
  assert.deepEqual(calls.map((c) => [c.url, c.key, c.body.size ?? c.body.aspect_ratio, c.body.background]), [['https://api.openai.com/v1/images/generations', 'Bearer secret', '1024x1024', 'transparent'], ['https://openrouter.ai/api/v1/images', 'Bearer secret', '9:16', 'opaque']])
  calls = answers(linked, file)
  assert.equal((await draw(config('zhipu', 'https://open.bigmodel.cn/api/paas/v4'))).type, 'image/jpeg')
  assert.deepEqual(calls.map((c) => [c.url, c.key, c.body?.size]), [['https://open.bigmodel.cn/api/paas/v4/images/generations', 'Bearer secret', '1728x960'], ['https://files.example/a.png', null, undefined]], 'the key stays with the service')
  calls = answers(() => Response.json({ output: { choices: [{ message: { content: [{ image: 'https://files.example/b.png' }] } }] } }), file)
  await draw(config('qwen', 'https://dashscope.aliyuncs.com/compatible-mode/v1'))
  assert.deepEqual([calls[0].url, calls[0].body.parameters.size, calls[0].body.input.messages[0].content], ['https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation', '2688*1536', [{ text: 'p' }]])
})

test('no picture, a refusal, a picture that can\'t be fetched: said, not put on the stage', async () => {
  const c = config('openai', 'https://api.openai.com/v1')
  for (const bad of [() => Response.json({}), () => Response.json({ data: [{ url: 'file:///etc/passwd' }] }), () => Response.json({ data: [{ b64_json: '%%%' }] }), () => new Response('not json')]) { answers(bad); await assert.rejects(draw(c), /没有返回图片/) }
  answers(() => Response.json({ error: { message: 'no' } }, { status: 401 })); await assert.rejects(draw(c), /refused 401/)
  answers(linked, () => new Response('', { status: 403 })); await assert.rejects(draw(c), /没能取回来/)
})

test('a picture drawn and paid for is asked for again when its address fails once; the service is asked only once', async () => {
  const c = config('zhipu', 'https://open.bigmodel.cn/api/paas/v4'), drops = () => { throw new Error('dropped') }
  for (const fails of [[drops], [() => new Response('', { status: 503 })], [drops, drops]]) {
    const calls = answers(linked, ...fails, file)
    assert.equal(await (await draw(c)).text(), 'png'); assert.equal(calls.filter((x) => x.body).length, 1, 'drawn once'); assert.equal(calls.length, 2 + fails.length)
  }
  const calls = answers(linked, drops, drops, drops); await assert.rejects(draw(c), /没能取回来/); assert.equal(calls.length, 4)
  // cancelled while it waits to ask again: no more is asked for
  const control = new AbortController(), few = answers(linked, () => { setTimeout(() => control.abort(), 20); throw new Error('dropped') }, file)
  await assert.rejects(drawPicture(c, { model: 'glm-image', prompt: 'p', what: 'background', upright: false }, control.signal, net)); assert.equal(few.length, 2)
})

test('shown the cast, each service in its own way; a model gets only the settings it lists', async () => {
  const like = 'data:image/png;base64,AAAA', open = config('openai', 'https://api.openai.com/v1'), router = config('openrouter', 'https://openrouter.ai/api/v1'), qwen = config('qwen', 'https://dashscope.aliyuncs.com/compatible-mode/v1')
  let calls = answers(inline, inline)
  await draw(open, 'background', false, { like }); await draw(open)
  assert.deepEqual(calls.map((c) => [c.url, c.body.images]), [['https://api.openai.com/v1/images/edits', [{ image_url: like }]], ['https://api.openai.com/v1/images/generations', undefined]])
  calls = answers(inline, inline, inline, inline)
  await draw(router, 'background', false, { like }); await draw(router, 'background', false, { model: 'google/gemini-nano-banana-3' }); await draw(router, 'sticker', false, { model: 'bytedance-seed/seedream-5-5' }); await draw(router, 'background', false, { model: 'someone/else' })
  assert.deepEqual(calls.map(({ body: { model: _m, prompt: _p, ...rest } }) => rest), [
    { aspect_ratio: '16:9', quality: 'high', output_format: 'png', background: 'opaque', input_references: [{ type: 'image_url', image_url: { url: like } }] },
    { aspect_ratio: '16:9', resolution: '2K' }, { aspect_ratio: '1:1', background: 'transparent', output_format: 'png' }, { aspect_ratio: '16:9' },
  ])
  calls = answers(() => Response.json({ output: { choices: [{ message: { content: [{ image: 'https://files.example/b.png' }] } }] } }), file)
  await draw(qwen, 'background', false, { like })
  assert.deepEqual([calls[0].body.input.messages[0].content, calls[0].body.parameters.prompt_extend], [[{ image: like }, { text: 'p' }], false])
  assert.deepEqual(['qwen-image-2.1-pro', 'qwen-image-3.0'].map(pictureService(qwen)!.clear), [true, false]); assert.equal(pictureService(config('zhipu', 'https://x'))!.sees, false)
})

test('the kind of picture is what came, not what was asked for', async () => {
  for (const [bytes, type] of [[[0xff, 0xd8, 0xff, 0xe0], 'image/jpeg'], [[0x52, 0x49, 0x46, 0x46], 'image/webp'], [[0x89, 0x50, 0x4e, 0x47], 'image/png']] as const) {
    answers(() => Response.json({ data: [{ b64_json: btoa(String.fromCharCode(...bytes)) }] })); assert.equal((await draw(config('openai', 'https://x/v1'))).type, type)
  }
})

test('a sticker is cut to what is drawn of it', () => {
  const alphas = (...a: number[]) => a.flatMap((v) => [0, 0, 0, v])
  assert.deepEqual(drawnBox(alphas(0, 0, 0, 0, 0, 200, 15, 0, 0, 90, 255, 0), 4, 3), { clear: true, box: { x: 1, y: 1, w: 2, h: 2 } })
  assert.deepEqual(drawnBox(alphas(255, 255), 2, 1), { clear: false, box: { x: 0, y: 0, w: 2, h: 1 } }); assert.deepEqual(drawnBox(alphas(0, 0), 2, 1), { clear: true, box: null })
})
