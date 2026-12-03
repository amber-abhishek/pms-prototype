import { useNavigate } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle, DownloadSimple, ShieldWarning, Tray } from '../../components/icons';
import { toast } from 'sonner';
import { Button, PageHeader, Pill, Pager, SearchInput, Sheet, Tabs, Toolbar, cx, listNav } from '../../components/ui';
import { appCounts, fmtN, useAlloc, type App, type AppStatus } from '../../data/allocations';
import { useOpen, useTab } from '../hooks';
import { EmptyArea, Foot, Grid, Ini, Person, St, type C } from './common';
import { AppDetail, statusLabel, type Pref } from './AppDetail';
import { AllocateSheet, RejectDialog } from './AppSheets';
import { applyFilters, fieldsFor, FilterPanel, type Filters } from './filters';
import { ColumnsMenu } from '../inventory/tableKit';

type TabId = 'To review' | 'Allocated' | 'Ended' | 'All';
const LEGACY: Record<string, TabId> = { 'Manual review': 'To review', Flagged: 'To review', New: 'To review', 'In review': 'To review', Offered: 'Allocated', Accepted: 'Allocated',  Declined: 'Ended', Rejected: 'Ended' };
const tabStatus: Record<TabId, AppStatus | null> = { 'To review': 'review', Allocated: 'allocated', Ended: 'rejected', All: null };
const PAGE = 25;

/* "24 Oct" within a cycle → a sortable number: newer cycles first, then the date inside the cycle's
   September-to-August year. A plain string sort put 28 May next to 28 Sep. */
const MON = ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
function dayKey(cycle: string, label?: string) {
  if (!label) return 0;
  const [d, m] = label.split(' ');
  return (+cycle.slice(0, 4) || 0) * 10000 + Math.max(0, MON.indexOf(m)) * 100 + (+d || 0);
}

/* Filters live at module level so they survive tab switches within the session (Flow 1 keeps them while she works). */
let saved: Filters | null = null;
/** Land on Applications filtered to one cycle (from the Cycles page). */
export const filterToCycle = (name: string) => { saved = { vals: { cycle: { v: name } }, order: ['cycle'] }; };

export function Applications() {
  const d = useAlloc();
  const nav = useNavigate();
  const [raw, setTab] = useTab<TabId>('All');
  const tab: TabId = LEGACY[raw] ?? (tabStatus[raw] !== undefined ? raw : 'All');
  const [open, setOpen] = useOpen();
  const liveCycle = d.cycles.find((c) => c.status === 'open')?.name ?? '2027/28';
  const defaults: Filters = { vals: { cycle: { v: liveCycle } }, order: ['cycle'] };
  const [fs, setFsState] = useState<Filters>(saved ?? defaults);
  const setFs = (f: Filters) => { saved = f; setFsState(f); };
  const fields = useMemo(() => fieldsFor(d.cycles.map((c) => c.name)), [d.cycles]);
  const counts = appCounts(d);
  const status = tabStatus[tab];
  const base = d.apps.filter((a) => (status ? a.status === status : true));
  /* The header search narrows the current tab by name or application number, on top of the filters. */
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const rows = applyFilters(base, fs, fields).filter((x) => !needle || x.name.toLowerCase().includes(needle) || x.ref.toLowerCase().includes(needle));
  const cycleSel = d.cycles.find((c) => c.name === fs.vals.cycle?.v);
  const notOpenYet = cycleSel?.status === 'upcoming';
  return (
    <>
      <PageHeader icon={Tray} title="Applications" crumbs={['Allocations']}>
        {/* Nothing to export before the first application. Auto-allocate is out for now (2026-12-02). */}
        {d.apps.length > 0 && <>
        <div className="w-[280px] min-w-[140px] shrink [&>label]:!w-full"><SearchInput value={q} onChange={setQ} placeholder="Search applications" /></div>
        <Button variant="primary" icon={DownloadSimple} onClick={() => toast.success(`Exporting ${fmtN(rows.length)} applications`, { description: 'The CSV downloads when it’s ready · filters are kept' })}>Export</Button>
        </>}
      </PageHeader>
      {/* The queue's views are page tabs again (the segmented tabs My tasks and Activity use), not sidebar rows. */}
      {d.apps.length > 0 && (
        <Toolbar right={<>
          <FilterPanel rows={base} fs={fs} setFs={setFs} fields={fields} />
          <TableDisplay tab={tab} />
        </>} heading={tab}>
          <Tabs value={tab} onChange={(v) => setTab(v as TabId)} tabs={[
            { id: 'All', label: 'All', count: counts.all }, { id: 'To review', label: 'To review', count: counts.review },
            { id: 'Allocated', label: 'Allocated', count: counts.allocated }, { id: 'Ended', label: 'Ended', count: counts.rejected },
          ]} />
        </Toolbar>
      )}
      {notOpenYet ? (
        <EmptyArea art="applications" icon={Tray} title="No applications yet" sub={`Applications open on ${cycleSel!.opens}.`}>
          <Button variant="primary" onClick={() => nav('/site/form')}>Open the form</Button>
          <Button onClick={() => { void navigator.clipboard?.writeText('https://accommodation.durham.ac.uk/apply'); toast.success('Portal link copied'); }}>Copy portal link</Button>
        </EmptyArea>
      ) : !d.apps.length ? (
        /* First login: nothing has come in yet, whatever the tab. The next step is a cycle to apply to. */
        <EmptyArea art="applications" icon={Tray} title="No applications yet" sub={d.cycles.length ? 'Applications show here once residents apply.' : 'Open a term to start taking applications.'}>
          {d.cycles.length
            ? <Button onClick={() => { void navigator.clipboard?.writeText('https://accommodation.durham.ac.uk/apply'); toast.success('Portal link copied'); }}>Copy portal link</Button>
            : <Button variant="primary" onClick={() => nav('/allocations/cycles?new=1')}>Open a term</Button>}
        </EmptyArea>
      ) : tab === 'To review' && counts.review === 0 ? (
        <EmptyArea art="queueClear" icon={CheckCircle} title="Queue clear" sub="New applications land here as residents apply." />
      ) : (
        <AppTable key={tab} tab={tab} rows={rows} open={open} setOpen={setOpen} />
      )}
    </>
  );
}

/* ---------------- Table tabs: All, To review (2026-12-02, was a split view), Allocated, Ended (was Rejected, 2026-12-02) ---------------- */
const TAG_TONE: Record<string, 'purple' | 'amber'> = { Requirements: 'purple', Eligibility: 'amber' };
const COLS: Record<string, { key: string; label: string }[]> = {
  All: [{ key: 'ref', label: 'Reference' }, { key: 'pref', label: '1st preference' }, { key: 'status', label: 'Status' }, { key: 'sub', label: 'Submitted' }],
  'To review': [{ key: 'ref', label: 'Reference' }, { key: 'pref', label: '1st preference' }, { key: 'needs', label: 'Needs' }, { key: 'wait', label: 'Waiting' }, { key: 'sub', label: 'Submitted' }],
  Allocated: [{ key: 'unit', label: 'Unit' }, { key: 'by', label: 'Allocated by' }, { key: 'on', label: 'On' }, { key: 'offer', label: 'Offer' }],
  Ended: [{ key: 'reason', label: 'Reason' }, { key: 'by', label: 'Ended by' }, { key: 'on', label: 'On' }, { key: 'emailed', label: 'Emailed' }],
};
/* Columns (2026-11-30): the Units picker (ColumnsMenu), not Display: drag to reorder, the eye to show or hide. Each
   tab keeps its shown columns in order for the session; Applicant and the row number stay first. */
let shownCols: Record<string, string[]> = {};
const shownOf = (tab: string) => shownCols[tab] ?? (COLS[tab] ?? []).map((c) => c.key);
function TableDisplay({ tab }: { tab: TabId }) {
  const [, force] = useState(0);
  return <ColumnsMenu options={(COLS[tab] ?? []).map((c) => ({ id: c.key, label: c.label }))} value={shownOf(tab)}
    onChange={(v) => { shownCols = { ...shownCols, [tab]: v }; force((n) => n + 1); window.dispatchEvent(new Event('alloc-cols')); }} />;
}

function AppTable({ tab, rows, open, setOpen }: { tab: TabId; rows: App[]; open: string | null; setOpen: (id: string | null) => void }) {
  const [, force] = useState(0);
  useEffect(() => { const h = () => force((n) => n + 1); window.addEventListener('alloc-cols', h); return () => window.removeEventListener('alloc-cols', h); }, []);
  const [allocating, setAllocating] = useState<{ a: App; p: Pref } | null>(null);
  const [rejecting, setRejecting] = useState<App | null>(null);
  const sel = rows.find((a) => a.id === open);
  const [page, setPage] = useState(0);
  const [newest, setNewest] = useState(false);
  useEffect(() => setPage(0), [rows.length]);
  const applicant: C<App> = { key: 'name', label: 'Applicant', render: (a) => <Person name={a.name} /> };
  const order = useMemo(() => (tab === 'All' || tab === 'To review' ? [...rows].sort((x, y) => (dayKey(x.cycle, x.submitted) - dayKey(y.cycle, y.submitted) || +x.ref - +y.ref) * (newest ? -1 : 1))
    : [...rows].sort((x, y) => dayKey(y.cycle, y.allocOn ?? y.rejOn) - dayKey(x.cycle, x.allocOn ?? x.rejOn) || +y.ref - +x.ref)), [rows, tab, newest]);
  const pages = Math.max(1, Math.ceil(order.length / PAGE));
  const shown = order.slice(page * PAGE, page * PAGE + PAGE);
  /* In To review a decision moves the sheet on to the next application in the list; elsewhere it closes. */
  const after = (a: App) => {
    if (tab !== 'To review') return setOpen(null);
    const i = order.findIndex((x) => x.id === a.id);
    setOpen(order[i + 1]?.id ?? order[i - 1]?.id ?? null);
  };
  useEffect(() => { const i = order.findIndex((a) => a.id === open); if (i >= 0) setPage(Math.floor(i / PAGE)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const cols: C<App>[] = tab === 'All' ? [
    applicant,
    { key: 'ref', label: 'Reference', render: (a) => <span className="font-mono text-[#737373]">APP-{a.ref}</span> },
    { key: 'pref', label: '1st preference', render: (a) => <span className="text-gray-500">{a.hall} · {a.room}</span> },
    { key: 'status', label: 'Status', render: (a) => <St s={statusLabel[a.status]} /> },
    { key: 'sub', label: 'Submitted', render: (a) => <span className="text-gray-500">{a.submitted}</span> },
  ] : tab === 'To review' ? [
    applicant,
    { key: 'ref', label: 'Reference', render: (a) => <span className="font-mono text-[#737373]">APP-{a.ref}</span> },
    { key: 'pref', label: '1st preference', render: (a) => <span className="text-gray-500">{a.hall} · {a.room}</span> },
    /* What a person has to look at: the seed's tag, else the note it came in with. */
    { key: 'needs', label: 'Needs', render: (a) => (a.tag ? <Pill tone={TAG_TONE[a.tag] ?? 'grey'}>{a.tag}</Pill> : a.toCheck?.length ? <Pill tone="amber">Evidence to check</Pill> : a.why ? <span className="text-gray-500 truncate">{a.why}</span> : <span className="text-gray-400">—</span>) },
    { key: 'wait', label: 'Waiting', render: (a) => <span className={cx('tabular-nums', a.waiting >= 7 ? 'font-semibold text-[#C11F14]' : a.waiting >= 5 ? 'font-semibold text-[#C2410C]' : 'font-medium text-gray-500')}>{a.waiting} {a.waiting === 1 ? 'day' : 'days'}</span> },
    { key: 'sub', label: 'Submitted', render: (a) => <span className="text-gray-500">{a.submitted}</span> },
  ] : tab === 'Allocated' ? [
    { key: 'name', label: 'Applicant', render: (a) => <span className="flex items-center gap-2"><Person name={a.name} />{a.override && <ShieldWarning size={14} className="text-[#C47A00] shrink-0" aria-label="Allocated with an override" />}</span> },
    { key: 'unit', label: 'Unit', render: (a) => a.unit },
    { key: 'by', label: 'Allocated by', render: (a) => <span className="text-gray-500">{a.allocBy}</span> },
    { key: 'on', label: 'On', render: (a) => <span className="text-gray-500">{a.allocOn}</span> },
    { key: 'offer', label: 'Offer', render: (a) => <St s={a.offer ?? 'Offer open'} /> },
  ] : [
    { key: 'name', label: 'Applicant', render: (a) => <span className="flex items-center gap-2"><Ini name={a.name} size={24} /><span className="font-medium text-gray-400 truncate">{a.name}</span></span> },
    { key: 'reason', label: 'Reason', render: (a) => a.reason },
    { key: 'by', label: 'Ended by', render: (a) => <span className="text-gray-400">{a.rejBy}</span> },
    { key: 'on', label: 'On', render: (a) => <span className="text-gray-400">{a.rejOn}</span> },
    { key: 'emailed', label: 'Emailed', render: (a) => (a.emailed ? <span className="flex items-center gap-1.5"><Check size={14} className="text-[#0B8A4C]" />Yes</span> : <span className="text-gray-400">No</span>) },
  ];
  /* Row number first, counted through the whole list, so page 2 carries on from 26. */
  const picked = COLS[tab] ? [cols[0], ...shownOf(tab).map((k) => cols.find((c) => c.key === k)).filter((c): c is C<App> => !!c)] : cols;
  const numbered: C<App>[] = [{ key: 'no', label: 'S.No.', className: 'w-[56px]', render: (a) => <span className="font-mono text-[#737373] tabular-nums">{order.indexOf(a) + 1}</span> }, ...picked];
  /* The foot counts the rows in the list (all filters applied), so it always matches what you can page through. */
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 overflow-auto">
        {order.length ? <Grid cols={numbered} fill={picked.length >= 6} rows={shown} onRow={(a) => setOpen(a.id)} selected={open} sort={tab === 'All' || tab === 'To review' ? { key: 'sub', dir: newest ? 'desc' : 'asc', onToggle: () => setNewest((v) => !v) } : undefined} /> : <EmptyArea icon={Tray} title={`Nothing in ${tab.toLowerCase()}`} sub="Clear a filter to see more." />}
      </div>
      {/* The footer every table page has: the count on the left, the numbered pager on the right. */}
      <Foot right={pages > 1 && <Pager pages={pages} page={page} onPage={setPage} />}>{pages > 1 && `Showing ${shown.length} of ${fmtN(order.length)} entries`}</Foot>
      <Sheet open={!!sel && !allocating && !rejecting} onClose={() => setOpen(null)} width={520} title="Application" nav={listNav(order, (a) => a.id === open, (a) => setOpen(a.id))}>
        {sel && <div className="-m-5 h-[calc(100%+40px)] flex"><AppDetail a={sel} onAllocate={(p) => setAllocating({ a: sel, p })} onReject={() => setRejecting(sel)} /></div>}
      </Sheet>
      {allocating && <AllocateSheet a={allocating.a} pref={allocating.p} onClose={() => setAllocating(null)} onDone={() => { const a = allocating.a; setAllocating(null); after(a); }} />}
      {rejecting && <RejectDialog a={rejecting} onClose={() => setRejecting(null)} onDone={() => { const a = rejecting; setRejecting(null); after(a); }} />}
    </div>
  );
}
