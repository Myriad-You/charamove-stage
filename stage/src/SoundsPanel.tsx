import { useEffect, useRef, useState } from 'react'
import { AudioLines, Bell, Drum, Frown, PartyPopper, Plus, Square, Trash2, Volume2, X } from 'lucide-react'
import { desktop } from './desktop'
import { tr } from './i18n'
import { addSounds, LONG, missingMade, MOST, playSound, removeSound, renameSound, restoreMade, setVolume, soundName, useSounds, type Sound } from './sounds'

const AGAIN = 500  // ms
const ICONS = { ding: Bell, drums: Drum, applause: PartyPopper, fail: Frown }
const Icon = ({ sound }: { sound: Sound }) => { const I = sound.made ? ICONS[sound.made] : AudioLines; return <I size={18} /> }

/** a hotkey as it is written on this system's keys */
const keysOf = (accelerator: string) => /Mac/i.test(navigator.platform)
  ? accelerator.split('+').map((k) => ({ control: '⌃', ctrl: '⌃', alt: '⌥', option: '⌥', shift: '⇧', command: '⌘', cmd: '⌘' })[k.toLowerCase()] ?? ` ${k}`).join('')
  : accelerator.replace(/Control/i, 'Ctrl')

export function SoundsPanel({ onClose, onHotkeys }: { onClose: () => void; onHotkeys: () => void }) {
  const { list, volume, playing, error } = useSounds()
  const [sorting, setSorting] = useState(false), [adding, setAdding] = useState(false)
  // the hotkeys that work now, by the pad's place
  const [keys, setKeys] = useState<Record<string, string>>({})
  // one of your own asked to go, and when: its file goes with it, so it asks for a second press, which the second half of
  // a double click is not
  const [asked, setAsked] = useState({ id: '', at: 0 })
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { void desktop?.hotkeys.list().then((all) => setKeys(Object.fromEntries(all.filter((k) => k.ok).map((k) => [k.do, keysOf(k.accelerator)]))), () => {}) }, [])
  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setAdding(true)
    try { await addSounds([...files]) } finally { setAdding(false) }
  }
  return <div className="card popover add sounds-panel" onPointerDown={(e) => e.stopPropagation()}
    /* Enter held down is one press */ onKeyDown={(e) => { if (e.repeat && e.key === 'Enter') e.preventDefault() }}>
    <header><span className="title">{tr('音效')}</span><button className="icon" data-close="true" aria-label={tr('关闭')} onClick={onClose}><X size={16} /></button></header>
    {sorting ? <div className="sound-rows">
      {list.map((s) => <div key={s.id}><Icon sound={s} />
        {s.made ? <b>{soundName(s)}</b> : <input defaultValue={s.name} maxLength={24} aria-label={tr('「{0}」的名字', s.name)} onChange={(e) => renameSound(s.id, e.target.value)} onBlur={(e) => { e.target.value = s.name }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />}
        {asked.id === s.id
          ? <button className="sound-sure" autoFocus aria-label={`${tr('删除「{0}」', s.name)}：${tr('再点一次')}`} onBlur={() => setAsked({ id: '', at: 0 })} onClick={(e) => { if (e.timeStamp - asked.at > AGAIN) removeSound(s.id) }}>{tr('再点一次')}</button>
          : <button className="icon danger" title={tr('删除「{0}」', soundName(s))} aria-label={tr('删除「{0}」', soundName(s))} onClick={(e) => s.made ? removeSound(s.id) : setAsked({ id: s.id, at: e.timeStamp })}><Trash2 size={15} /></button>}</div>)}
      {missingMade(list).length > 0 && <button className="link" onClick={restoreMade}>{tr('放回自带的音效')}</button>}
    </div> : <div className="sound-pads">
      {list.map((s) => { const going = playing.includes(s.id), key = keys[`sound:${s.place}`]
        return <button key={s.id} className={`sound-pad${going ? ' on' : ''}`} aria-pressed={going} title={soundName(s)} onClick={() => void playSound(s)}>
          {going && s.secs > LONG ? <Square size={18} fill="currentColor" /> : <Icon sound={s} />}<b>{soundName(s)}</b>{key && <small>{key}</small>}</button> })}
      {list.length < MOST && <button className="sound-pad new" disabled={adding} onClick={() => file.current?.click()}><Plus size={18} /><b>{tr('加音效')}</b></button>}
    </div>}
    <input ref={file} type="file" accept="audio/*" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = '' }} />
    <label className="sound-volume"><Volume2 size={16} /><input type="range" min={0} max={1} step={.01} value={volume} aria-label={tr('音效音量')} style={{ '--p': volume * 100 + '%' } as React.CSSProperties} onChange={(e) => setVolume(+e.target.value)} /><span className="num">{Math.round(volume * 100)}%</span></label>
    {error && <p className="hint error sound-error" role="alert">{error}</p>}
    <footer>
      {desktop && !sorting && <button className="link" onClick={onHotkeys}>{tr('设热键')}</button>}
      <button className="link sound-sort" onClick={() => setSorting(!sorting)}>{tr(sorting ? '完成' : '改名和删除')}</button>
    </footer>
  </div>
}
