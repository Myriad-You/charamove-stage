import { tr } from './i18n'
import { useEffect, useRef, useState } from 'react'
import { desktop, shortcutName, type Shortcut } from './desktop'
import { features } from './core/platform'
import { useScene } from './scene'
import { ui } from './shell/ui'
import { useSounds } from './sounds'

/** what a row is about: the first that knows its command */
const GROUPS = [
  { label: '镜头', from: 'scenes', has: (cmd: string) => cmd.startsWith('shot:') },
  { label: '音效', from: 'sounds', has: (cmd: string) => cmd.startsWith('sound:') },
  { label: '聊天和直播', has: (cmd: string) => /^(ai-|ptt|throw)/.test(cmd) },
  { label: '角色', has: () => true },
]
const groupOf = (cmd: string) => GROUPS.find((g) => g.has(cmd))!, numberOf = (cmd: string) => Number(cmd.split(':')[1])

export function HotkeysPanel() {
  // null until read: nothing to change or save before that
  const [bindings, setBindings] = useState<Shortcut[] | null>(null), [error, setError] = useState('')
  // global hotkeys start off: they take keys away from every other program while on
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    if (!desktop) return
    void desktop.hotkeys.list().then(setBindings, (e: Error) => setError(e.message))
    void (desktop.hotkeys.enabled?.() ?? Promise.resolve(true)).then(setOn, () => setOn(true))
  }, [])
  // opened from the scenes' menu or the sounds' card: at their rows
  const box = useRef<HTMLDivElement>(null), read = !!bindings
  useEffect(() => { const { back } = ui.get(); if (read && (back === 'scenes' || back === 'sounds')) box.current?.querySelector(`[data-group="${back}"]`)?.scrollIntoView({ block: 'start' }) }, [read])
  // a row for each scene and sound effect, its key empty until it is given one; emptied again, it has none
  const { list } = useSounds(), { scenes } = useScene(), numbered = (b: Shortcut) => /^(shot|sound):/.test(b.do)
  const saved = bindings ?? [], rows = bindings && [...bindings, ...[...scenes.map((_, i) => `shot:${i + 1}`), ...list.map((s) => `sound:${s.place}`)].filter((cmd) => !saved.some((b) => b.do === cmd)).map((cmd): Shortcut => ({ accelerator: '', do: cmd, ok: true }))]
  const change = (cmd: string, accelerator: string) => setBindings(rows!.map((b) => b.do === cmd ? { ...b, accelerator } : b))
  const save = async () => {
    try { setBindings(await desktop!.hotkeys.set(saved.filter((b) => !numbered(b) || b.accelerator.trim()).map(({ accelerator, do: cmd }) => ({ accelerator, do: cmd })))); setError('') }
    catch (e) { setError((e as Error).message) }
  }
  const toggle = async (next: boolean) => {
    if (!desktop?.hotkeys.enable) return
    try {
      const all = await desktop.hotkeys.enable(next)
      // a key changed and not saved yet stays as typed
      setBindings((mine) => mine?.map((b) => all.find((k) => k.do === b.do && k.accelerator === b.accelerator) ?? { ...b, ok: true }) ?? all)
      setOn(next); setError('')
    }
    catch (e) { setError((e as Error).message) }
  }
  if (!features.globalHotkeys || !desktop) return <p className="hint">{tr("切到游戏窗口也能控制角色")}</p>
  return <div className="hotkey-settings" ref={box}>
    {desktop.hotkeys.enable && <label className="switch spaced hotkeys-on"><span>{tr("启用全局热键")}</span><input type="checkbox" checked={!!on} disabled={on === null} onChange={(e) => void toggle(e.target.checked)} /><i /></label>}
    {rows && [GROUPS[3], GROUPS[0], GROUPS[1], GROUPS[2]].map((group) => <section key={group.label} data-group={group.from}><h4>{tr(group.label)}</h4>
    {group === GROUPS[0] && <p className="hint">{tr("按镜头菜单里的顺序；删掉一个，后面的往前挪一位")}</p>}
    {group === GROUPS[3] && <p className="hint">{tr("作用于选中的角色，没选时是「我来演」的角色")}</p>}
    {rows.filter((b) => groupOf(b.do) === group).sort((a, b) => numbered(a) ? numberOf(a.do) - numberOf(b.do) : 0).map((binding) => <label className="hotkey-row" key={binding.do}><span>{shortcutName(binding.do)}</span>
      <input aria-label={shortcutName(binding.do) + tr("热键")} value={binding.accelerator} placeholder={numbered(binding) ? tr('如 Control+Alt+T，留空就是不用') : undefined} onChange={(e) => change(binding.do, e.target.value)} />
      {on && !binding.ok && binding.accelerator && <small className="error">{tr(binding.why ?? '')}</small>}
    </label>)}</section>)}
    {error && <p className="error">{tr(error)}</p>}
    <div className="row end"><button onClick={() => void desktop!.hotkeys.reset().then(setBindings, (e: Error) => setError(e.message))}>{tr("恢复默认")}</button><button className="primary" disabled={!bindings} onClick={() => void save()}>{tr("保存热键")}</button></div>
  </div>
}
