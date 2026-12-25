import { Check, Copy, Plus, Sparkles, Trash } from 'lucide-react'
import { goTo } from './cut'
import { useHotkeyNames } from './hotkeyKeys'
import { store, useScene } from './scene'
import { tr } from './i18n'
import { Menu } from './shell/Menu'

export function ScenesMenu({ close, onStartPage, onHotkeys }: { close: () => void; onStartPage?: () => void; onHotkeys?: () => void }) {
  const keys = useHotkeyNames()
  const { scene, scenes } = useScene()
  return <Menu className={`shots-menu${onHotkeys ? ' has-keys' : ''}`}>
    {onStartPage && <button className="shot-start" onClick={onStartPage}><Sparkles size={14} />{tr('开始页')}</button>}
    <header><b>{tr('镜头')}</b><span className="num">{scenes.length}</span><small className="shot-saved">{tr('已自动保存')}</small></header>
    <div className="shots-list">
      {scenes.map((shot, index) => <div className={`shot-row${shot.id === scene.id ? ' active' : ''}`} key={shot.id}>
        <button className="shot-choice" aria-current={shot.id === scene.id ? 'true' : undefined} onClick={() => { goTo(shot.id); close() }}>
          <span className="shot-number num">{index + 1}</span><span>{shot.name || tr('未命名舞台')}</span>{shot.id === scene.id && <Check size={15} />}{keys[`shot:${index + 1}`] && <small className="shot-key">{keys[`shot:${index + 1}`]}</small>}
        </button>
        {shot.wipe && <label className="switch shot-wipe" title={tr('切到这个镜头时，用花边幕布过渡')}><span>{tr('转场')}</span><input type="checkbox" checked={!shot.wipe.off} onChange={(e) => store.setWipe(shot.id, e.target.checked)} /><i /></label>}
        <button className="icon danger" disabled={scenes.length === 1} title={tr('删除镜头')} onClick={() => store.removeScene(shot.id)}><Trash size={14} /></button>
      </div>)}
    </div>
    {scenes.some((shot) => shot.wipe) && <p className="hint">{tr('打开「转场」，切到那个镜头时先拉一下幕布')}</p>}
    <footer><button onClick={() => { store.addScene(); close() }}><Copy size={14} />{tr('复制当前镜头')}</button><button onClick={() => { store.addScene(true); store.select(null); close() }}><Plus size={14} />{tr('空白镜头')}</button></footer>
    {onHotkeys && <button className="link shot-hotkeys" onClick={onHotkeys}>{tr('设热键')}</button>}
  </Menu>
}
