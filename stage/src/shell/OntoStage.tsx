// The two ways a character comes onto the stage, behind one button: 放一个角色 (your own) and 请朋友上台 (a friend's,
// 好友联播). Each is a card of its own (Rail.tsx, CollabPanel.tsx) under this same head, so they read as one with two pages.
import { useEffect, useRef } from 'react'
import { Plus, X } from 'lucide-react'
import { roomState, useRoom } from '../collab/session'
import { features } from '../core/platform'
import { tr } from '../i18n'
import { ui, useUi } from './ui'

const PAGES = [['add', '放一个角色'], ['collab', '请朋友上台']] as const
type Page = (typeof PAGES)[number][0]

/** 好友联播's state where it is entered: on (a dot), and friends asking to join (how many) */
export function FriendState() {
  const collab = useRoom()
  return <span className="friend-state">{collab.phase === 'on' && <i className="live-dot on" />}{collab.pending.length > 0 && <span className="room-count" title={tr('等你接纳')}>{collab.pending.length}</span>}</span>
}

/** the page moved to from the other one: its tab takes the focus once it is there */
let moved: Page | null = null

/** opens the card, on the friends' page while someone waits to be let in; or closes it */
function toggleOntoStage() {
  const { pop } = ui.get()
  moved = null
  ui.setPop(pop === 'add' || pop === 'collab' ? null : features.collab && roomState().pending.length ? 'collab' : 'add')
}

/** 角色: a round + that stands with the cast's faces, after the last of them (StageBar.tsx) */
export function OntoStageButton({ onUse }: { onUse: () => void }) {
  const { pop } = useUi(), waiting = useRoom().pending.length
  return <button data-tool="add" className={`sb-cell sb-add${pop === 'add' || pop === 'collab' ? ' on' : ''}`} title={features.collab ? `${tr('放一个角色')} / ${tr('请朋友上台')}` : tr('放一个角色')}
    aria-label={tr('角色') + (features.collab && waiting ? ` · ${tr('等你接纳')} ${waiting}` : '')} onClick={() => { onUse(); toggleOntoStage() }}>
    <span className="face"><em><Plus size={18} /></em>{features.collab && <FriendState />}</span><span className="sb-name">{tr('角色')}</span>
  </button>
}

export function OntoStageHead({ page, onClose }: { page: Page; onClose: () => void }) {
  const { pop } = useUi(), tabs = useRef<HTMLDivElement>(null)
  useEffect(() => { if (pop !== page || moved !== page) return; moved = null; tabs.current?.querySelector<HTMLElement>('.on')?.focus() }, [pop, page])
  const move = (to: Page) => { if (to !== page) { moved = to; ui.setPop(to) } }
  return <>
    <header><span className="title">{features.collab ? tr('角色') : tr('放一个角色')}</span><button className="icon" data-close="true" aria-label={tr('关闭')} onClick={() => { moved = null; onClose() }}><X size={16} /></button></header>
    {features.collab && <div ref={tabs} className="seg card-pages" role="tablist" aria-label={tr('角色')} onKeyDown={(e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
      e.preventDefault(); e.stopPropagation()
      move(e.key === 'Home' ? 'add' : e.key === 'End' ? 'collab' : page === 'add' ? 'collab' : 'add')
    }}>{PAGES.map(([id, label]) => <button key={id} role="tab" data-page={id} aria-selected={page === id} tabIndex={page === id ? 0 : -1} className={page === id ? 'on' : ''} onClick={() => move(id)}>{tr(label)}{id === 'collab' && <FriendState />}</button>)}</div>}
  </>
}
