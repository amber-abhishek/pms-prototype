import * as React from "react"

import { cn } from "../../lib/cn"
import { GhostZone } from '../headerCtx'

/* Steady columns (2026-11-30): sorting or paging swapped in rows of other lengths and the auto layout re-sized every
   column, so the table bounced. Each table lays out naturally once, then its header widths are locked with a fixed
   layout; it re-measures only when its columns change (the header's text) or its box changes width, never for new rows.
   Cells clip what doesn't fit (styles.css, table[data-locked]). Widths it set are marked so it only clears its own. */
function useSteadyColumns(table: React.RefObject<HTMLTableElement | null>) {
  const sig = React.useRef('');
  const relock = React.useCallback(() => {
    const t = table.current;
    const head = t?.tHead?.rows[0];
    if (!t || !head || !t.offsetWidth) return;
    const ths = [...head.cells] as HTMLElement[];
    ths.forEach((th) => { if (th.dataset.lockW) { th.style.width = ''; delete th.dataset.lockW; } });
    t.removeAttribute('data-locked');
    const ws = ths.map((th) => th.getBoundingClientRect().width);
    ths.forEach((th, i) => { if (!th.style.width) { th.style.width = `${ws[i]}px`; th.dataset.lockW = '1'; } });
    t.setAttribute('data-locked', '');
  }, [table]);
  React.useLayoutEffect(() => {
    const head = table.current?.tHead?.rows[0];
    const next = head ? `${head.cells.length}|${[...head.cells].map((c) => c.textContent).join('|')}` : '';
    if (next !== sig.current) { sig.current = next; relock(); }
  });
  React.useEffect(() => {
    const box = table.current?.parentElement;
    if (!box) return;
    let w = box.clientWidth;
    const ro = new ResizeObserver(() => { if (box.clientWidth !== w) { w = box.clientWidth; relock(); } });
    ro.observe(box);
    return () => ro.disconnect();
  }, [relock, table]);
}

// No overflow on the wrapper: the page scroller owns scrolling, so the sticky header keeps working.
const Table = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement>
>(({ className, ...props }, ref) => {
  const own = React.useRef<HTMLTableElement | null>(null);
  useSteadyColumns(own);
  const setRef = (el: HTMLTableElement | null) => { own.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el; };
  return (
    <div className="relative w-full">
      <table
        ref={setRef}
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  );
})
Table.displayName = "Table"

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn("[&_tr]:border-b-0", className)} {...props} />
))
TableHeader.displayName = "TableHeader"

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <GhostZone.Provider value>
    <tbody
      ref={ref}
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  </GhostZone.Provider>
))
TableBody.displayName = "TableBody"

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn(
      "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
      className
    )}
    {...props}
  />
))
TableFooter.displayName = "TableFooter"

const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <tr
    ref={ref}
    className={cn(
      /* Connect rows: #E5E5E5 rule, hover #FAFAFA at 70% */ "border-b border-[#E5E5E5] transition-colors hover:bg-[#FAFAFA]/70 data-[state=selected]:bg-[#F5F9FF] data-[state=selected]:shadow-[inset_2px_0_0_#2563EB]",
      className
    )}
    {...props}
  />
))
TableRow.displayName = "TableRow"

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      /* Amber Connect table head: 42px #FAFAFA row, Geist Mono 13/20 medium uppercase at 0.02em, #737373 */ "h-[42px] bg-[#FAFAFA] shadow-[inset_0_-1px_0_#E5E5E5] px-3 text-left align-middle text-[#737373] font-mono uppercase text-[13px] leading-5 tracking-[0.02em] font-medium whitespace-nowrap [&:has([role=checkbox])]:pr-0",
      className
    )}
    {...props}
  />
))
TableHead.displayName = "TableHead"

const MON = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)'
const DAY = `\\d{1,2} ${MON}(?: \\d{4})?`
/* Amounts, counts, IDs and dates: Connect sets these in Geist Mono (invoice numbers, dates, totals). */
const MONO_RE = new RegExp(`^(?:[\\d£$€%.,:+\\-–/×x ()]+(?: ?(?:wk|weeks?|units?|beds?|rooms?|days?))?|${DAY}(?: [–-] ${DAY})?|${MON} \\d{4}|\\d{1,2} ${MON} \\d{1,2}:\\d{2})$`)
const isMono = (x: unknown) => (typeof x === 'string' || typeof x === 'number') && /\d/.test(String(x)) && MONO_RE.test(String(x).trim())
/** Connect data cells: a number, an amount, a date or a duration, bare or in a plain span, is 14px regular Geist Mono in #737373.
 *  A span that already sets its own colour or weight (a red count, a bold total) keeps it and only gets the mono face. */
const OWN_LOOK = /\b(?:text-(?:\[#|gray-|red-|green-|blue-|amber-|orange-|ink\b|muted)|font-(?:medium|semibold|bold))/
export function monoize(v: React.ReactNode): React.ReactNode {
  if (isMono(v)) return <span className="font-mono tabular-nums font-normal text-[#737373]">{v}</span>
  if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(v) && v.type === 'span' && isMono(v.props.children))
    return React.cloneElement(v, { className: cn(v.props.className, 'font-mono tabular-nums', !OWN_LOOK.test(v.props.className ?? '') && 'font-normal text-[#737373]') })
  return v
}

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, children, ...props }, ref) => (
  <td
    ref={ref}
    className={cn(
      /* Connect rows: 56px, 12px each side of a cell, so columns sit 24px apart (8px read cramped, 2026-11-30; the table's
         edges keep their own padding, set by the wrapper); text 14/20 medium ink (Bookings: IDs, names, listing) */ "h-14 px-3 py-2 align-middle text-sm leading-5 font-medium text-[#0A0A0A] [&:has([role=checkbox])]:pr-0",
      className
    )}
    {...props}
  >{monoize(children)}</td>
))
TableCell.displayName = "TableCell"

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    className={cn("mt-4 text-sm text-muted-foreground", className)}
    {...props}
  />
))
TableCaption.displayName = "TableCaption"

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
