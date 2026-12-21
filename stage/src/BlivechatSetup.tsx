// blivechat beside the room (AudiencePanel.tsx): its folder is chosen once, and Stage's plugin is put there
// (desktop/src/blivechat.ts). Until then there is nothing to connect to.
import { useEffect, useState } from 'react'
import type { BlivechatState } from '../../protocol/src/blivechat'
import { bridge } from './chat/blivechat'
import { tr } from './i18n'

export function BlivechatSetup({ on, onReady }: { on: boolean; onReady: (ready: boolean) => void }) {
  const app = bridge(), [state, setState] = useState<BlivechatState | null>(null), [fresh, setFresh] = useState(false)
  useEffect(() => { let here = true; app?.get().then((now) => { if (here) setState(now) }, () => {}); return () => { here = false } }, [app])
  useEffect(() => onReady(!!state?.folder), [state, onReady])
  if (!app || !state) return null
  const run = (what: () => Promise<BlivechatState>) => () => { what().then((now) => { setState(now); setFresh(!!now.folder && !now.error) }, () => {}) }
  return <div className="chat-setup">
    {state.error && <p className="hint error" role="status">{state.error === 'not-blivechat' ? tr('这不是 blivechat 的文件夹：选 blivechat.exe 所在的那个') : tr('插件没能写进这个文件夹')}</p>}
    {!state.folder ? <>
      <p className="hint">{tr('已经在用 blivechat 开播的话，可以让它用身份码收弹幕，再转给这里')}</p>
      <button onClick={run(app.choose)}>{tr('选择 blivechat 文件夹')}</button>
    </> : <>
      {fresh && !on && <p className="hint ok" role="status">{tr('插件装好了，重启 blivechat 后生效')}</p>}
      <div className="row"><p className="hint">{state.folder}</p><button className="link" onClick={run(app.choose)}>{tr('更换')}</button><button className="link" onClick={run(app.remove)}>{tr('移除插件')}</button></div>
    </>}
  </div>
}
