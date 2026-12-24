// The top bar: the stage's name and its menu, edit / show, undo, templates, 直播间, 录制, 输出到 OBS, and one menu for what
// is needed less: the mixer, the project, settings and the keys; on a phone, that menu has what doesn't fit.
import { PRODUCT } from '../core/product'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Menu, CircleHelp, Ellipsis, FolderOpen, LayoutTemplate, LoaderCircle, MessagesSquare, Volume2, MonitorPlay, Pencil, Play, Redo2, Save, Settings, Undo2 } from 'lucide-react'
import { playDemo } from '../brain'
import { talk } from '../conversation'
import { store, useScene } from '../scene'
import { cancel as pttCancel } from '../ptt'
import { OTHER_TEMPLATES, TEMPLATES, type TemplateId } from '../templates'
import { GOALS } from './goals'
import type { Goal } from '../scene'
import { downloadProject, openProject, projectFile } from '../project'
import { ScenesMenu } from '../ScenesMenu'
import { tr, useLocale } from '../i18n'
import { features } from '../core/platform'
import { ui, useUi } from './ui'
import { useNarrow } from './hooks'
import { useFold } from './fold'
import { FriendState } from './OntoStage'
import { RecordButton } from './RecordCard'
import { throwsName } from '../throws'

/** 更多, open: a press elsewhere closes it, and who came by the keyboard is back at its button once it goes */
function MoreItems({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const menu = box.current!, anchor = menu.parentElement!
    const down = (e: PointerEvent) => { if (!anchor.contains(e.target as Node)) ui.setPop(null) }
    addEventListener('pointerdown', down, true)
    return () => { removeEventListener('pointerdown', down, true); if (menu.querySelector(':focus-visible')) anchor.querySelector('button')!.focus() }
  }, [])
  return <div className="card dropdown" ref={box}>{children}</div>
}

export function TopBar({ onTemplate, onGoal }: { onTemplate: (id: TemplateId) => void; onGoal: (goal: Goal) => void }) {
  const { pop, castOpen } = useUi(), toggle = ui.toggle, say = ui.say
  const onStartPage = () => ui.setPop('start'), onCast = () => ui.set((now) => ({ castOpen: !now.castOpen }))
  const { scene, canUndo, canRedo } = useScene()
  const narrow = useNarrow(), bar = useRef<HTMLElement>(null)
  useFold(bar, !narrow, useLocale())
  const openRoom = () => toggle('live')
  const file = useRef<HTMLInputElement>(null)
  const [io, setIO] = useState<'save' | 'open' | null>(null), [progress, setProgress] = useState(0)
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])
  const save = async () => {
    if (task.current) return
    const ctrl = new AbortController(); task.current = ctrl; setIO('save'); setProgress(0)
    try { const blob = await projectFile(store.project(), ctrl.signal, setProgress); ctrl.signal.throwIfAborted(); downloadProject(blob, scene.name) }
    catch (error) { if (!ctrl.signal.aborted) say((error as Error).message) }
    finally { if (task.current === ctrl) { task.current = null; setIO(null) } }
  }
  const open = async (file?: File) => {
    if (!file || task.current) return
    const ctrl = new AbortController(); task.current = ctrl; setIO('open')
    try {
      const { project, missing, dropped } = await openProject(file, ctrl.signal)
      ctrl.signal.throwIfAborted(); pttCancel(); talk.detach(); playDemo(false); store.replaceProject(project)
      const notes = [missing ? tr("{0} 个角色要重新导入", missing) : '', dropped ? tr("{0} 张图片的地址不受支持，已跳过", dropped) : '']
      if (missing || dropped) say(notes.filter(Boolean).join(' '))
    } catch (error) { if (!ctrl.signal.aborted) say((error as Error).message) }
    finally { if (task.current === ctrl) { task.current = null; setIO(null) } }
  }
  return (
    <header className="topbar" ref={bar} onPointerDown={(e) => e.stopPropagation()}>
      <div className="left">
        <button className="brand-home" title={tr("开始页")} aria-label={tr("开始页")} onClick={onStartPage}><img className="mark" src={`${import.meta.env.BASE_URL}${PRODUCT.mark}`} alt={PRODUCT.name} /></button>
        <div className="menu-anchor scene-switcher"><span className="scene-tag" aria-hidden="true" onClick={() => toggle('scenes')}>{tr('镜头')}</span><input className="name" value={scene.name} aria-label={tr("舞台名字")} onChange={(e) => store.set({ name: e.target.value })} /><button className={pop === "scenes" ? "icon on" : "icon"} title={tr("切换镜头")} aria-expanded={pop === "scenes"} onClick={() => toggle("scenes")}><ChevronDown size={15} /></button>{pop === "scenes" && <ScenesMenu close={() => toggle(null)} onStartPage={() => { toggle(null); onStartPage() }} />}</div>
      </div>
      <div className="seg mode">
        <button className="on" title={tr("编辑")} aria-label={tr("编辑")}><Pencil size={13} /><span className="mode-label">{tr("编辑")}</span></button>
        <button onClick={() => store.setMode('show')} title={tr("只留画面（Esc 回来）")} aria-label={tr("预览")}><Play size={13} /><span className="mode-label">{tr("预览")}</span></button>
      </div>
      <div className="right">
        <button className="icon" title={tr("撤销（⌘Z）")} disabled={!canUndo} onClick={store.undo}><Undo2 size={16} /></button>
        <button className="icon" title={tr("重做（⇧⌘Z）")} disabled={!canRedo} onClick={store.redo}><Redo2 size={16} /></button>
        <span className="sep" />
        <div className="menu-anchor">
          <button className={`templates-button${pop === 'templates' ? ' on' : ''}`} title={tr("模板")} onClick={() => toggle('templates')}><LayoutTemplate size={15} />{tr("模板")}<ChevronDown size={13} /></button>
          {pop === 'templates' && (
            <div className="card dropdown">
              {/* what the start page offers, by the same names: the goals, then the other templates */}
              {GOALS.map((g) => <button key={g.id} className="item" onClick={() => { toggle(null); onGoal(g.id) }}><b>{tr(g.label)}</b><span>{tr(g.hint)}</span></button>)}
              <span className="sep" />
              {TEMPLATES.filter((t) => OTHER_TEMPLATES.includes(t.id)).map((t) => <button key={t.id} className="item" onClick={() => onTemplate(t.id)}><b>{tr(t.label ?? '')}</b><span>{tr(t.hint ?? '')}</span></button>)}
            </div>
          )}
        </div>
        <button className={`live-room-button${pop === 'live' ? ' on' : ''}`} title={`${tr('直播间')} · ${tr('弹幕')} · ${throwsName()}`} onClick={openRoom}><MessagesSquare size={15} />{tr('直播间')}</button>
        <RecordButton on={pop === 'record'} toggle={() => toggle('record')} />
        <button className="primary output-button" title={tr("输出到 OBS")} onClick={() => toggle('output')}><MonitorPlay size={15} />{narrow ? 'OBS' : tr("输出到 OBS")}</button>
        <input ref={file} type="file" accept=".livstage,.json,.zip" hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = '' }} />
        {/* a phone: what the top bar and the bar over the stage hold, in one menu; its settings are beside it */}
        {narrow && <div className="menu-anchor narrow-menu">
          <button className={`icon more-button${pop === 'more' ? ' on' : ''}`} aria-label={tr('更多')} aria-expanded={pop === 'more'} onClick={() => { if (castOpen && pop !== 'more') onCast(); toggle('more') }}><Menu size={16} /><FriendState /></button>
          {pop === 'more' && <div className="card dropdown">
            <button className={`item${castOpen ? ' on' : ''}`} onClick={() => { toggle(null); onCast() }}><b>{tr('角色列表')}</b></button>
            {features.collab && <button className="item" onClick={() => toggle('collab')}><b>{tr('请朋友上台')}<FriendState /></b></button>}
            <button className="item" disabled={!canUndo} onClick={store.undo}><b>{tr('撤销')}</b></button>
            <button className="item" disabled={!canRedo} onClick={store.redo}><b>{tr('重做')}</b></button>
            <button className="item" onClick={openRoom}><b>{tr('直播间')}</b></button>
            <button className="item" onClick={() => toggle('mixer')}><b>{tr('调音台')}</b></button>
            <button className="item" disabled={!!io} onClick={() => { toggle(null); file.current?.click() }}><b>{tr('打开项目')}</b></button>
            <button className="item" disabled={!!io} onClick={() => { toggle(null); void save() }}><b>{tr('保存项目')}</b></button>
          </div>}
        </div>}
        {narrow ? <button className={`icon${pop === 'settings' ? ' on' : ''}`} title={tr("设置")} onClick={() => toggle('settings')}><Settings size={16} /></button> : <div className="menu-anchor more-menu">
          <button className={`more-button${pop === 'more' || pop === 'mixer' || pop === 'settings' || pop === 'help' ? ' on' : ''}`} title={tr('更多')} aria-label={tr('更多')} aria-expanded={pop === 'more'} onClick={() => toggle('more')}><Ellipsis size={16} /></button>
          {pop === 'more' && <MoreItems>
            <button className="item" onClick={() => toggle('mixer')}><Volume2 size={16} />{tr('调音台')}</button>
            <hr />
            <button className="item" disabled={!!io} onClick={() => { toggle(null); file.current?.click() }}><FolderOpen size={16} />{tr('打开项目')}</button>
            <button className="item" disabled={!!io} onClick={() => { toggle(null); void save() }}><Save size={16} />{tr('保存项目')}</button>
            <hr />
            <button className="item" onClick={() => toggle('settings')}><Settings size={16} />{tr('设置')}</button>
            <button className="item" onClick={() => toggle('help')}><CircleHelp size={16} />{tr('快捷键')}<kbd>?</kbd></button>
          </MoreItems>}
        </div>}
      </div>
      {io && createPortal(<div className="project-progress" role="dialog" aria-modal="true" onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); task.current?.abort() } if (event.key === 'Tab') { event.preventDefault(); event.currentTarget.querySelector('button')?.focus() } }} aria-label={tr(io === 'open' ? '正在打开项目…' : '正在保存项目…')}>
        <div className="card"><LoaderCircle className="spin" size={22} /><b>{tr(io === 'open' ? '正在打开项目…' : '正在保存项目…')}</b>{io === 'save' && <progress value={progress} max={1} />}<button autoFocus onClick={() => task.current?.abort()}>{tr('取消')}</button></div>
      </div>, document.body)}
    </header>
  )
}
