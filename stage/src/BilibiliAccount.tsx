// The streamer's Bilibili sign-in, beside the room (AudiencePanel.tsx): a QR code for Bilibili's phone app. The app does
// the signing in and keeps it (desktop/src/bilibili.ts); here only the code, how it goes and the account's name are seen.
import { useEffect, useMemo, useState } from 'react'
import { encode } from 'uqr'
import type { BilibiliState } from '../../protocol/src/bilibili'
import { bridge } from './chat/bilibili'
import { tr } from './i18n'

function Code({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const { data, size } = encode(text, { ecc: 'M', border: 4 })
    return { size, path: data.map((row, y) => row.map((on, x) => on ? `M${x} ${y}h1v1h-1z` : '').join('')).join('') }
  }, [text])
  return <svg className="bilibili-code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={tr('B站登录二维码')} shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#000" /></svg>
}

export function BilibiliAccount() {
  const app = bridge(), [state, setState] = useState<BilibiliState | null>(null)
  useEffect(() => {
    if (!app) return
    let here = true
    const off = app.onState(setState)
    app.get().then((now) => { if (here) setState(now) }, () => {})
    return () => { here = false; off() }
  }, [app])
  if (!app || !state) return null
  const run = (what: () => Promise<BilibiliState>) => () => { what().then(setState, () => {}) }
  const { account, login } = state, again = (label: string) => <button onClick={run(app.login)}>{label}</button>
  if (account) return <div className="bilibili-account">
    <div className="row"><p className="hint ok">{account.name ? tr('已登录 B站：{0}', account.name) : tr('已登录 B站')}</p><button className="link" onClick={run(app.signOut)}>{tr('退出登录')}</button></div>
    {!state.kept && <p className="hint">{tr('这台电脑没有系统加密，关掉应用后要重新登录')}</p>}
  </div>
  return <div className="bilibili-account">
    {!login ? <>
      <p className="hint warn">{state.ended ? tr('B站登录失效了，请重新扫码') : tr('没登录 B站：现在几乎收不到弹幕，观众名字也会打码')}</p>
      {again(tr('扫码登录'))}
      <p className="hint">{tr('登录只用来读弹幕，加密存在这台电脑上，只发给 B站')}</p>
    </> : <>
      {login.step === 'starting' && <p className="hint" role="status">{tr('正在获取二维码…')}</p>}
      {login.step === 'waiting' && <><Code text={login.link} /><p className="hint" role="status">{tr('用 B站手机 App 扫码，再在手机上确认')}</p></>}
      {login.step === 'scanned' && <p className="hint" role="status">{tr('已扫码，在手机上确认登录')}</p>}
      {login.step === 'expired' && <p className="hint warn" role="status">{tr('二维码过期了')}</p>}
      {login.step === 'failed' && <p className="hint error" role="status">{login.why === 'network' ? tr('没能连上 B站，登录没有完成') : tr('B站没有接受这次登录')}</p>}
      <div className="row">
        {login.step === 'expired' && again(tr('换一张二维码'))}
        {login.step === 'failed' && again(tr('重试'))}
        <button className="link" onClick={run(app.cancelLogin)}>{tr('取消')}</button>
      </div>
    </>}
  </div>
}
