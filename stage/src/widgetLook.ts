// A look for the 直播素材 from a few words of the streamer's, made by the text model they already use: it answers with
// colours, shapes and the words to show, as data; nothing it says is run, and whatever is off is put right (readLook).
import { askModel, modelOf, type BrainConfig } from './brain'
import { getLocale, tr } from './i18n'
import { lookPrompt, readMade, type Made } from './widgets'

export const LANGUAGE: Record<string, string> = { 'zh-Hans': 'Simplified Chinese', 'zh-Hant': 'Traditional Chinese', en: 'English', ja: 'Japanese' }

export async function makeLook(brain: BrainConfig, style: string, signal: AbortSignal): Promise<Made> {
  const model = modelOf(brain)
  if (!model) throw new Error(tr('先在「设置 → 连接」里设置文字模型'))
  const made = readMade(await askModel(model, [{ role: 'system', content: lookPrompt(LANGUAGE[getLocale()] ?? 'English') }, { role: 'user', content: style.slice(0, 300) }], 700, signal))
  if (!made) throw new Error(tr('模型没有给出能用的样式，换个说法再试一次'))
  return made
}
