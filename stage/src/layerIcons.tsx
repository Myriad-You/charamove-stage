// one sheet and which way it goes: up out of the sheet, or down from it (lucide's own pair differs only in which of two
// small squares is whole, and at this size the two read the same)
const Sheet = ({ size, sheet, arrow }: { size: number; sheet: string; arrow: string }) =>
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={sheet} /><path d={arrow} /></svg>

export const Forward = ({ size = 15 }: { size?: number }) => <Sheet size={size} sheet="M7 13.5 2.5 16 12 21.5 21.5 16 17 13.5" arrow="M12 16V3M7.5 7.5 12 3l4.5 4.5" />
export const Backward = ({ size = 15 }: { size?: number }) => <Sheet size={size} sheet="M7 10.5 2.5 8 12 2.5 21.5 8 17 10.5" arrow="M12 8v13M7.5 16.5 12 21l4.5-4.5" />
