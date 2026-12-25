// LivLiv's own wordmark, as on livliv.ai (the first half of public/wordmark.svg), for the places here that stand for the
// site: its account, its models and voices, its characters.
import { Fragment, type ReactNode } from 'react'

/** drawn in the text's colour with the brand's coral; its height is the text's (.livliv-mark in styles.css) */
export const LivLivMark = () => <svg className="livliv-mark" viewBox="27 44 430 133" aria-hidden="true" focusable="false">
  <path d="M101.5 62.5V141.5Q101.5 158.5 115.5 158.5M145 107.5V158.5M176.3 107.5L200.5 158.5L224.7 107.5M257.5 62.5V141.5Q257.5 158.5 271.5 158.5M303 107.5V158.5M335.3 107.5L359.5 158.5L383.7 107.5" fill="none" stroke="currentColor" strokeWidth="25" strokeLinecap="round" strokeLinejoin="round" />
  <path d="M40.5 122L49.5 142.1M60.5 122L69.5 142.1M421.5 122L412.5 142.1M441.5 122L432.5 142.1" fill="none" stroke="#ff4d5e" strokeWidth="12.5" strokeLinecap="round" />
  <circle cx="145" cy="67" r="13.5" fill="#ff4d5e" /><path d="M293.5 69H312.5A8 8 0 0 1 312.5 85H293.5A8 8 0 0 1 293.5 69Z" fill="#ff4d5e" />
</svg>

/** a heading with livliv.ai in it, in any language: the name is the wordmark, still read and found as text. LivLiv
 *  Enterprise (siteName.ts) keeps its name in words */
export function LivLivName({ children }: { children: string }): ReactNode {
  const words = children.split(/(?<![\w.])livliv\.ai/)
  return words.length < 2 ? children : <span className="livliv-name">{words.map((text, i) => <Fragment key={i}>{i > 0 && <span><LivLivMark /><span className="sr-only">livliv.ai</span></span>}{text}</Fragment>)}</span>
}
