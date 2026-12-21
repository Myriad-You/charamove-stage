import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ModelConfig } from '../src/brain'
import { drawPicture, picturePrompt, pictureService, type Net } from '../src/drawPicture'
import { LOOKS } from '../src/widgets'

const config = (provider: string, base: string): ModelConfig => ({ kind: 'openai', provider, base, key: 'secret', model: 'm' })
let net: Net
type Call = { url: string; key: string | null; body: any }  // eslint-disable-line @typescript-eslint/no-explicit-any
function answers(...list: (() => Response)[]) {
  const calls: Call[] = []
  net = { send: async (url, init) => { calls.push({ url, key: new Headers(init.headers).get('authorization'), body: init.body ? JSON.parse(String(init.body)) : null }); return list.shift()!() }, failed: async (r) => new Error(`refused ${r.status}`) }
  return calls
}
const draw = (c: ModelConfig, what: 'background' | 'sticker' = 'background', upright = false) => drawPicture(c, { model: pictureService(c)!.model, prompt: 'p', what, upright }, new AbortController().signal, net)
const inline = () => Response.json({ data: [{ b64_json: btoa('png') }] }), linked = () => Response.json({ data: [{ url: 'https://files.example/a.png' }] }), file = () => new Response('png', { headers: { 'content-type': 'image/jpeg' } })

test('only services whose interface is known, and only with a key', () => {
  for (const id of ['openai', 'openrouter', 'zhipu', 'qwen']) assert.ok(pictureService(config(id, 'https://x/v1')))
  for (const c of [null, config('deepseek', 'https://x'), config('constructor', 'https://x'), { ...config('openai', 'https://x'), key: '' }]) assert.equal(pictureService(c), null)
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

test('what it is asked: the streamer\'s words first, then what the picture is for', () => {
  const look = LOOKS[2].look
  assert.match(picturePrompt(' 灯塔 ', 'background', look), /^灯塔\n\n.*No text/s); assert.match(picturePrompt('水母', 'sticker', look), /transparent.*#161a36/s)
})
