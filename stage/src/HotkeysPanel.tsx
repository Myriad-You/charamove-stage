import { tr } from './i18n'
import { useEffect, useState } from 'react'
import { desktop, shortcutName, type Shortcut } from './desktop'
import { features } from './core/platform'
import { useSounds } from './sounds'
export function HotkeysPanel() {
  const [bindings, setBindings] = useState<Shortcut[]>([]), [error, setError] = useState('')
  // global hotkeys start off: they take keys away from every other program while on
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    if (!desktop) return
    void desktop.hotkeys.list().then(setBindings, (e: Error) => setError(e.message))
    void (desktop.hotkeys.enabled?.() ?? Promise.resolve(true)).then(setOn, () => setOn(true))
  }, [])
  // a row for each sound effect, its key empty until it is given one; emptied again, it has none
  const { list } = useSounds(), isSound = (b: Shortcut) => b.do.startsWith('sound:')
  const rows = [...bindings, ...list.map((s) => `sound:${s.place}`).filter((cmd) => !bindings.some((b) => b.do === cmd)).map((cmd): Shortcut => ({ accelerator: '', do: cmd, ok: true }))]
  const change = (cmd: string, accelerator: string) => setBindings(rows.map((b) => b.do === cmd ? { ...b, accelerator } : b))
  const save = async () => {
    try { setBindings(await desktop!.hotkeys.set(bindings.filter((b) => !isSound(b) || b.accelerator.trim()).map(({ accelerator, do: cmd }) => ({ accelerator, do: cmd })))); setError('') }
    catch (e) { setError((e as Error).message) }
  }
  const toggle = async (next: boolean) => {
    if (!desktop?.hotkeys.enable) return
    try { setBindings(await desktop.hotkeys.enable(next)); setOn(next); setError('') }
    catch (e) { setError((e as Error).message) }
  }
  if (!features.globalHotkeys || !desktop) return <p className="hint">{tr("切到游戏窗口也能控制角色")}</p>
  return <div className="hotkey-settings">
    {desktop.hotkeys.enable && <label className="switch spaced"><span>{tr("启用全局热键")}</span><input type="checkbox" checked={!!on} disabled={on === null} onChange={(e) => void toggle(e.target.checked)} /><i /></label>}
    <p className="hint">{tr("作用于选中的角色，没选时是「我来演」的角色")}</p>
    {rows.map((binding) => <label className="hotkey-row" key={binding.do}><span>{shortcutName(binding.do)}</span>
      <input aria-label={shortcutName(binding.do) + tr("热键")} value={binding.accelerator} placeholder={isSound(binding) ? tr('如 Control+Alt+T，留空就是不用') : undefined} onChange={(e) => change(binding.do, e.target.value)} />
      {on && !binding.ok && binding.accelerator && <small className="error">{tr(binding.why ?? '')}</small>}
    </label>)}
    {error && <p className="error">{tr(error)}</p>}
    <div className="row end"><button onClick={() => void desktop!.hotkeys.reset().then(setBindings, (e: Error) => setError(e.message))}>{tr("恢复默认")}</button><button className="primary" onClick={() => void save()}>{tr("保存热键")}</button></div>
  </div>
}
