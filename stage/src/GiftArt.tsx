// The gift alert's three pictures in the right panel (WidgetSettings.tsx): a small gift's, a big one's, a membership's.
// Each can be changed, taken away and tried; what makes a gift big is asked only once there is a picture to change by it.
import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { pictureFile, usePicture } from './assets'
import type { GivenBody } from './chat/source'
import { simulateEvent } from './danmaku'
import { tr } from './i18n'
import { store } from './scene'
import { trimmed } from './stagePicture'
import { readArt, TIERS, type GiftPic, type Tier, type WidgetItem } from './widgets'

type Alert = WidgetItem & { type: 'alert' }
const Thumb = ({ pic }: { pic: GiftPic }) => { const { url, error } = usePicture(pic.asset); return url ? <img src={url} alt="" /> : error ? <span title={error}>×</span> : null }
/** a pretend gift of this size */
const pretend = (tier: Tier, big: number): GivenBody => tier === 2 ? { kind: 'sub' } : { kind: 'cheer', bits: tier ? big : Math.min(100, big - 1) }

export function GiftArt({ it }: { it: Alert }) {
  const input = useRef<HTMLInputElement>(null), asked = useRef<{ id: string; tier: Tier }>({ id: it.id, tier: 0 }), [error, setError] = useState('')
  const put = (id: string, tier: Tier, pic: GiftPic | null) => {
    // as it is now: another may have come while this one was read
    const now = store.get().items.find((i): i is Alert => i.id === id && i.kind === 'widget' && i.type === 'alert')
    if (now) store.patch(id, { art: readArt(TIERS.map((t) => t.tier === tier ? pic : now.art?.[t.tier])) })
  }
  const choose = async (file?: File) => {
    if (!file) return
    const { id, tier } = asked.current
    try { const { key, url } = await pictureFile((await trimmed(file)).file); put(id, tier, { asset: key, url }); setError('') } catch (e) { setError((e as Error).message) }
  }
  return <div className="field"><span>{tr('配图')}</span>
    <div className="gift-art">{TIERS.map(({ tier, label }) => { const pic = it.art?.[tier], name = tr(label)
      return <div key={tier}>
        <button className="gift-pic" aria-label={pic ? tr('换{0}的图', name) : tr('给{0}加一张图', name)} title={pic ? tr('换一张图') : tr('用一张图片')} onClick={() => { asked.current = { id: it.id, tier }; input.current?.click() }}>{pic ? <Thumb pic={pic} /> : <ImagePlus size={16} />}</button>
        {pic && <button className="icon gift-off" aria-label={tr('去掉{0}的图', name)} onClick={() => put(it.id, tier, null)}><X size={12} /></button>}
        <small>{name}</small>
        <button aria-label={tr('试一下{0}', name)} onClick={() => simulateEvent(pretend(tier, it.big))}>{tr('试一下')}</button>
      </div> })}</div>
    <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = '' }} />
    {error && <p className="error" role="alert">{error}</p>}
  </div>
}
