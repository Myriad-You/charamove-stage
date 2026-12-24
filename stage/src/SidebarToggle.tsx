import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { tr } from './i18n'

/** folds the panel on the right to a tab, and back */
export function SidebarToggle({ folded, label, onToggle }: { folded: boolean; label: string; onToggle: () => void }) {
  const Arrow = folded ? ChevronLeft : ChevronRight
  const action = tr(folded ? '展开{0}' : '收起{0}', label)
  return <button className={`sidebar-toggle ${folded ? 'collapsed' : 'expanded'}`} onPointerDown={(e) => e.stopPropagation()} onClick={onToggle} aria-label={action} title={action} aria-expanded={!folded}>
    {folded && <SlidersHorizontal size={17} />}{folded && <span>{label}</span>}<Arrow size={15} />
  </button>
}
