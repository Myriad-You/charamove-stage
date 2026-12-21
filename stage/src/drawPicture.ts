// A picture for the stage (its background, or a sticker with nothing behind it) drawn by the image model of the service
// the streamer's own text model is with, with the same key. Only services whose documents were read are here; each has
// its own request and answer (read 2026-12-20).
import type { ModelConfig } from './brain'
import { tr } from './i18n'
import type { Look } from './widgets'

export type Draw = 'background' | 'sticker'
type Job = { model: string; prompt: string; what: Draw; upright: boolean }
type Service = {
  model: string
  /** it can leave the background out */
  clear: boolean
  url: (base: string) => string
  body: (job: Job) => object
  /** where the picture is in its answer: the picture itself (base64) or an address that soon ends */
  read: (answer: any) => { data?: unknown; url?: unknown }  // eslint-disable-line @typescript-eslint/no-explicit-any
}
const pick = ({ what, upright }: Job, wide: string, tall: string, square: string) => what === 'sticker' ? square : upright ? tall : wide
const first = (answer: any) => ({ data: answer?.data?.[0]?.b64_json, url: answer?.data?.[0]?.url })  // eslint-disable-line @typescript-eslint/no-explicit-any
const SERVICES: Record<string, Service> = {
  openai: {
    model: 'gpt-image-2.5-sunburst', clear: true, url: (base) => `${base}/images/generations`, read: first,
    body: (j) => ({ model: j.model, prompt: j.prompt, n: 1, size: pick(j, '1536x864', '864x1536', '1024x1024'), output_format: 'png', background: j.what === 'sticker' ? 'transparent' : 'opaque' }),
  },
  openrouter: {
    model: 'openai/gpt-image-2.5-sunburst', clear: true, url: (base) => `${base}/images`, read: first,
    body: (j) => ({ model: j.model, prompt: j.prompt, n: 1, aspect_ratio: pick(j, '16:9', '9:16', '1:1'), output_format: 'png', response_format: 'b64_json', background: j.what === 'sticker' ? 'transparent' : 'opaque' }),
  },
  zhipu: {
    model: 'glm-image', clear: false, url: (base) => `${base}/images/generations`, read: first,
    body: (j) => ({ model: j.model, prompt: j.prompt, size: pick(j, '1728x960', '960x1728', '1280x1280') }),
  },
  qwen: {
    model: 'qwen-image-2.0', clear: false, url: (base) => `${new URL(base).origin}/api/v1/services/aigc/multimodal-generation/generation`,
    read: (answer) => ({ url: answer?.output?.choices?.[0]?.message?.content?.find?.((c: { image?: unknown }) => c?.image)?.image }),
    body: (j) => ({ model: j.model, input: { messages: [{ role: 'user', content: [{ text: j.prompt }] }] }, parameters: { n: 1, size: pick(j, '2688*1536', '1536*2688', '1024*1024') } }),
  },
}
export const pictureService = (c: ModelConfig | null) => c && c.key && Object.hasOwn(SERVICES, c.provider) ? SERVICES[c.provider] : null

/** what it is asked to draw: the streamer's words, what the picture is for, and the overlays' colours */
export function picturePrompt(words: string, what: Draw, look: Look) {
  const colours = `Colours that go with ${look.bg}, ${look.line} and ${look.accent}.`
  return words.trim().slice(0, 600) + '\n\n' + (what === 'sticker'
    ? `One decorative sticker for a live stream, the subject alone and whole, on a transparent background, no text. ${colours}`
    : `Background art for a live stream, filling the frame. No text, no logos, no people. Keep the middle calm: a character stands there. ${colours}`)
}

/** how a request goes out (brain.ts: through the desktop app when there is one), and what a refusal says */
export type Net = { send: (url: string, init: RequestInit, wait: number) => Promise<Response>; failed: (r: Response) => Promise<Error> }
const MOST = 40 * 2 ** 20, WAIT = 180_000
function decoded(data: string): Blob {
  if (data.length > MOST * 1.4) throw new Error(tr('模型没有返回图片，换个说法再试一次'))
  const bytes = Uint8Array.from(atob(data.replace(/^data:[^,]*,/, '')), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: 'image/png' })
}
export async function drawPicture(c: ModelConfig, job: Job, signal: AbortSignal, net: Net): Promise<File> {
  const service = pictureService(c)
  if (!service) throw new Error(tr('这个服务还不能画图'))
  const r = await net.send(service.url(c.base.replace(/\/+$/, '')), { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key}` }, body: JSON.stringify(service.body(job)) }, WAIT)
  if (!r.ok) throw await net.failed(r)
  const { data, url } = service.read(await r.json().catch(() => null))
  let blob: Blob
  if (typeof data === 'string' && data) { try { blob = decoded(data) } catch { throw new Error(tr('模型没有返回图片，换个说法再试一次')) } }
  else if (typeof url === 'string' && /^https?:\/\//.test(url)) {
    // the picture's own address is another host's: the key doesn't go there
    const picture = await net.send(url, { signal }, WAIT)
    if (!picture.ok) throw new Error(tr('图片画好了，但没能取回来'))
    blob = await picture.blob()
    if (blob.size > MOST) throw new Error(tr('图片画好了，但没能取回来'))
  } else throw new Error(tr('模型没有返回图片，换个说法再试一次'))
  return new File([blob], `${job.what}.png`, { type: blob.type.startsWith('image/') ? blob.type : 'image/png' })
}
