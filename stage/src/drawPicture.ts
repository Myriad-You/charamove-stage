// A picture for the stage (its background, or a sticker with nothing behind it) drawn by the image model of the service
// the streamer's own text model is with, with the same key. Only services whose documents were read are here; each has
// its own request and answer (read 2026-12-21). What it is asked for: picturePrompt.ts.
import type { ModelConfig } from './brain'
import { features, type Host } from './core/platform'
import { tr } from './i18n'

/** sheet: several large things with nothing behind them, on one wider picture */
export type Draw = 'background' | 'sticker' | 'sheet'
/** like: the cast as it stands on the stage (a data: address), for the model to draw in the same hand */
type Job = { model: string; prompt: string; what: Draw; upright: boolean; like?: string }
type Service = {
  /** offered, the first unless another is chosen; any other name can be typed */
  models: readonly string[]
  /** this model can leave the background out */
  clear: (model: string) => boolean
  /** it can be shown a picture to go by */
  sees: boolean
  /** the most characters it takes, where that is less than what we ask with */
  most?: number
  url: (base: string, job: Job) => string
  body: (job: Job) => object
  /** where the picture is in its answer: the picture itself (base64) or an address that soon ends */
  read: (answer: any) => { data?: unknown; url?: unknown }  // eslint-disable-line @typescript-eslint/no-explicit-any
}
const pick = ({ what, upright }: Job, wide: string, tall: string, square: string, sheet: string) => what === 'sticker' ? square : what === 'sheet' ? sheet : upright ? tall : wide
const first = (answer: any) => ({ data: answer?.data?.[0]?.b64_json, url: answer?.data?.[0]?.url })  // eslint-disable-line @typescript-eslint/no-explicit-any
const SERVICES: Record<string, Service> = {
  openai: {
    models: ['gpt-image-2.6-sunburst', 'gpt-image-2.6-flare'], clear: () => true, sees: true, read: first,
    url: (base, j) => `${base}/images/${j.like ? 'edits' : 'generations'}`,
    body: (j) => ({ model: j.model, prompt: j.prompt, size: pick(j, '1536x864', '864x1536', '1024x1024', '1536x1024'), quality: 'high', output_format: 'png', background: j.what === 'background' ? 'opaque' : 'transparent', ...(j.like ? { images: [{ image_url: j.like }] } : {}) }),
  },
  // each model takes its own settings, and one it doesn't know can be refused: only what these list
  openrouter: {
    models: ['openai/gpt-image-2.6-sunburst', 'google/gemini-nano-banana-3', 'bytedance-seed/seedream-5-5'], clear: () => true, sees: true, read: first,
    url: (base) => `${base}/images`,
    body: (j) => ({
      model: j.model, prompt: j.prompt, aspect_ratio: pick(j, '16:9', '9:16', '1:1', '3:2'),
      ...(j.model.startsWith('openai/') ? { quality: 'high', output_format: 'png', background: 'opaque' } : /nano-banana|seedream/.test(j.model) && j.what !== 'sticker' ? { resolution: '2K' } : {}),
      ...(j.what !== 'background' ? { background: 'transparent', ...(j.model.includes('seedream') ? { output_format: 'png' } : {}) } : {}), ...(j.like ? { input_references: [{ type: 'image_url', image_url: { url: j.like } }] } : {}),
    }),
  },
  zhipu: {
    models: ['glm-image'], clear: () => false, sees: false, most: 1000, url: (base) => `${base}/images/generations`, read: first,
    body: (j) => ({ model: j.model, prompt: j.prompt, size: pick(j, '1728x960', '960x1728', '1280x1280', '1568x1056') }),
  },
  // 2.1 leaves the background out when the words ask for it; there is no setting. prompt_extend would write ours anew
  qwen: {
    models: ['qwen-image-2.1-pro', 'qwen-image-3.0-pro', 'qwen-image-3.0'], clear: (model) => model.includes('2.1'), sees: true,
    url: (base) => `${new URL(base).origin}/api/v1/services/aigc/multimodal-generation/generation`,
    read: (answer) => ({ url: answer?.output?.choices?.[0]?.message?.content?.find?.((c: { image?: unknown }) => c?.image)?.image }),
    body: (j) => ({ model: j.model, input: { messages: [{ role: 'user', content: [...(j.like ? [{ image: j.like }] : []), { text: j.prompt }] }] }, parameters: { n: 1, size: pick(j, '2688*1536', '1536*2688', '1024*1024', '2352*1568'), prompt_extend: false } }),
  },
}
/** Bailian answers with the picture's address on its storage, which livliv.ai's pages may not fetch (their
 *  Content-Security-Policy): drawn there, it would be paid for and lost */
const here = (provider: string, host: Host) => host !== 'site' || provider !== 'qwen'
export const pictureService = (c: ModelConfig | null, host = features.host) => c && c.key && Object.hasOwn(SERVICES, c.provider) && here(c.provider, host) ? SERVICES[c.provider] : null
/** which keys can draw here, for whoever has none of them */
export const pictureKeys = (host = features.host) => host === 'site' ? tr('用 OpenAI 或 OpenRouter 的密钥做文字模型时，可以在这里画背景和贴纸。阿里云百炼要在桌面版里画') : tr('用 OpenAI、OpenRouter、智谱或阿里云百炼的密钥做文字模型时，可以在这里画背景和贴纸')

/** how a request goes out (brain.ts: through the desktop app when there is one), and what a refusal says */
export type Net = { send: (url: string, init: RequestInit, wait: number) => Promise<Response>; failed: (r: Response) => Promise<Error> }
const MOST = 40 * 2 ** 20, WAIT = 180_000
function decoded(data: string): Blob {
  if (data.length > MOST * 1.4) throw new Error(tr('模型没有返回图片，换个说法再试一次'))
  const base64 = data.replace(/^data:[^,]*,/, ''), bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: base64.startsWith('/9j/') ? 'image/jpeg' : base64.startsWith('UklGR') ? 'image/webp' : 'image/png' })
}
/** a picture already drawn, and paid for, from its address: asked for up to three times, as drawing it again would be
 *  paid for again. One the storage refuses (4xx) isn't asked for again */
async function fetched(url: string, signal: AbortSignal, net: Net): Promise<Blob> {
  for (let tries = 1; ; tries++) {
    try {
      const r = await net.send(url, { signal }, WAIT)
      if (r.ok) { const blob = await r.blob(); if (blob.size <= MOST) return blob }
      if (r.status < 500) break
    } catch (error) { if (signal.aborted) throw error }
    if (tries === 3) break
    await new Promise((done) => setTimeout(done, tries * 400))
    signal.throwIfAborted()
  }
  throw new Error(tr('图片画好了，但没能取回来'))
}
export async function drawPicture(c: ModelConfig, job: Job, signal: AbortSignal, net: Net): Promise<File> {
  const service = pictureService(c)
  if (!service) throw new Error(tr('这个服务还不能画图'))
  const r = await net.send(service.url(c.base.replace(/\/+$/, ''), job), { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key}` }, body: JSON.stringify(service.body(job)) }, WAIT)
  if (!r.ok) throw await net.failed(r)
  const { data, url } = service.read(await r.json().catch(() => null))
  let blob: Blob
  if (typeof data === 'string' && data) { try { blob = decoded(data) } catch { throw new Error(tr('模型没有返回图片，换个说法再试一次')) } }
  else if (typeof url === 'string' && /^https?:\/\//.test(url)) {
    // the picture's own address is another host's: the key doesn't go there
    blob = await fetched(url, signal, net)
  } else throw new Error(tr('模型没有返回图片，换个说法再试一次'))
  return new File([blob], `${job.what}.png`, { type: blob.type.startsWith('image/') ? blob.type : 'image/png' })
}

/** the box around what is drawn (alpha 16 and up), null when nothing is; clear: some of the picture is see-through */
export function drawnBox(data: ArrayLike<number>, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, clear = false
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (data[i] < 16) { clear = true; continue }
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
  }
  return { clear, box: x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } }
}
