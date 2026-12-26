// OBS in 输出到 OBS (OutputPanel.tsx; the desktop app): connecting to it, Stage's scene made there in one press, its scenes
// paired with Stage's, and going on air. Starting and stopping the stream each take a second press.
import { useState } from 'react'
import { OBS_ADDRESS, readObsAddress, type ObsSetup, type ObsStream } from '../../protocol/src/obs'
import { tr } from './i18n'
import { openOutput, outputClear, outputOpen } from './link'
import { bridge, heard, pair, useObs } from './obs'
import { useScene } from './scene'

const clock = (ms: number) => { const s = Math.floor(ms / 1000), two = (n: number) => String(n).padStart(2, '0'); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` }
const SOUND: Record<Extract<ObsSetup, { ok: true }>['sound'], () => string> = {
  with: () => tr('角色声音会和画面一起进 OBS'), made: () => tr('角色声音也加好了'),
  already: () => tr('OBS 已经在录整台电脑的声音，角色声音包含在里面'), manual: () => tr('这个版本的 OBS 加不了角色声音，请手动添加应用音频'),
}
const REFUSED: Record<Extract<ObsSetup, { ok: false }>['why'], () => string> = {
  unsupported: () => tr('这个 OBS 没有能用的窗口采集，请按下面的步骤手动设置'), elsewhere: () => tr('OBS 在另一台电脑上，采集不到这里的窗口'),
  'no-window': () => tr('输出窗口没能打开，请再试一次'), failed: () => tr('OBS 没有完成设置，请再试一次'),
}

export function ObsLink() {
  const app = bridge(), { obs } = useObs(), { scene, scenes } = useScene()
  const [password, setPassword] = useState(''), [address, setAddress] = useState<string | null>(null), [bad, setBad] = useState(false)
  const [busy, setBusy] = useState(false), [done, setDone] = useState<ObsSetup | null>(null)
  if (!app || !obs) return null
  const connect = () => {
    const at = readObsAddress(address ?? obs.address)
    setBad(!at)
    if (!at) return
    setDone(null)
    app.connect(at, password || null).then(heard, () => setBad(true))
    setPassword(''); setAddress(null)
  }
  const setUp = async () => {
    setBusy(true); setDone(null)
    if (!outputOpen()) openOutput(scene.width, scene.height, outputClear({ scenes }))
    try { setDone(await app.setUp()) } catch { setDone({ ok: false, why: 'failed' }) } finally { setBusy(false) }
  }
  if (obs.status !== 'on') {
    const trying = obs.status === 'connecting' || obs.status === 'waiting'
    return <section className="obs-link">
      <h4>{tr('自动设置 OBS')}</h4>
      {trying ? <div className="row"><p className="hint" role="status">{obs.status === 'waiting' ? tr('等待 OBS：请打开 OBS，并开启它的 WebSocket 服务器') : tr('正在连接…')}</p><button className="link" onClick={() => void app.disconnect().then(heard)}>{tr('取消')}</button></div> : <>
        {obs.status === 'password' && <p className="hint error" role="status">{tr('密码不对，请重新填写')}</p>}
        {obs.status === 'refused' && <p className="hint error" role="status">{tr('这个 OBS 太旧，请更新到 28 或以上')}</p>}
        <p className="hint">{tr('在 OBS 打开「工具 → WebSocket 服务器设置」，勾选开启，再点「显示连接信息」复制密码')}</p>
        <form className="row" onSubmit={(e) => { e.preventDefault(); connect() }}>
          <input type="password" autoComplete="off" value={password} placeholder={obs.password && obs.status !== 'password' ? tr('密码已保存') : tr('OBS 的 WebSocket 密码')} aria-label={tr('OBS 的 WebSocket 密码')} onChange={(e) => setPassword(e.target.value)} />
          <button type="submit">{tr('连接')}</button>
        </form>
        <details className="obs-address"><summary>{tr('端口改过，或 OBS 在别的电脑上')}</summary>
          <label className="field"><span>{tr('地址')}</span><input value={address ?? obs.address} placeholder={OBS_ADDRESS} onChange={(e) => setAddress(e.target.value)} /></label>
          {obs.password && <button className="link" onClick={() => void app.forget().then(heard)}>{tr('忘掉保存的密码')}</button>}
        </details>
        {bad && <p className="hint error" role="status">{tr('地址不对，例如 {0}', OBS_ADDRESS)}</p>}
      </>}
    </section>
  }
  return <section className="obs-link">
    <div className="row"><h4>{tr('已连接 OBS {0}', obs.version)}</h4><button className="link" onClick={() => void app.disconnect().then(heard)}>{tr('断开')}</button></div>
    <div className="row"><button className={obs.own ? '' : 'primary'} disabled={busy} onClick={() => void setUp()}>{busy ? tr('正在设置…') : obs.own ? tr('重新设置场景') : tr('一键设置场景')}</button>
      {obs.own && obs.own !== obs.scene && <button onClick={() => void app.scene(obs.own!)}>{tr('切到「{0}」', obs.own)}</button>}</div>
    {done && <p className={'hint ' + (done.ok ? done.sound === 'manual' ? 'warn' : 'ok' : 'error')} role="status">{done.ok ? `${tr('OBS 里有了场景「{0}」', done.scene)}。${SOUND[done.sound]()}` : REFUSED[done.why]()}</p>}
    {!done && !obs.own && <p className="hint">{tr('会在 OBS 里新建一个场景，放进输出窗口和角色声音。你原来的场景不会改动')}</p>}
    <Pairs scenes={obs.scenes} />
    <OnAir stream={obs.stream} scene={obs.scene} />
  </section>
}

function Pairs({ scenes }: { scenes: string[] }) {
  const { pairs } = useObs(), { scenes: shots } = useScene()
  return <details className="obs-pairs"><summary>{tr('镜头和 OBS 场景一起切换')}</summary>
    <p className="hint">{tr('选好以后，在任何一边切换，另一边都会跟着切')}</p>
    {shots.map((shot) => { const name = shot.name || tr('未命名舞台'), chosen = pairs[shot.id] ?? ''
      return <label className="field" key={shot.id}><span>{name}</span><select value={chosen} onChange={(e) => pair(shot.id, e.target.value)}>
        <option value="">{tr('不跟着切')}</option>
        {chosen && !scenes.includes(chosen) && <option value={chosen}>{tr('{0}（OBS 里没有了）', chosen)}</option>}
        {scenes.map((s) => <option key={s} value={s}>{s}</option>)}
      </select></label> })}
  </details>
}

function OnAir({ stream, scene }: { stream: ObsStream; scene: string }) {
  const app = bridge()!, [asking, setAsking] = useState(false), { state } = stream, off = state === 'off'
  const go = () => { setAsking(false); void app.stream(off).catch(() => {}) }
  return <div className="obs-air">
    {off ? stream.failed && <p className="hint error" role="status">{tr('OBS 没能开播，请在 OBS 的「设置 → 直播」里检查平台和推流码')}</p>
      : <p className={'hint ' + (state === 'live' ? 'ok' : 'warn')} role="status">{state === 'starting' ? tr('正在开播…') : state === 'stopping' ? tr('正在停播…') : state === 'reconnecting' ? tr('直播断线，OBS 正在重连') : tr('直播中 {0}', clock(stream.time)) + (stream.dropped >= 0.01 ? ' · ' + tr('丢帧 {0}%', Math.round(stream.dropped * 100)) : '')}</p>}
    {asking ? <><p className="hint">{off ? tr('OBS 现在的场景是「{0}」，开播后观众会看到它', scene) : tr('停播后，观众就看不到了')}</p>
      <div className="row"><button className="danger" onClick={go}>{off ? tr('确定开播') : tr('确定停播')}</button><button onClick={() => setAsking(false)}>{tr('取消')}</button></div></>
      : state !== 'stopping' && <button onClick={() => setAsking(true)}>{off ? tr('用 OBS 开播') : tr('停播')}</button>}
  </div>
}
