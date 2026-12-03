import { useRef, useState, type ReactNode } from 'react';
import { ArrowsLeftRight, Check, DownloadSimple, FileText, Prohibit, Warning } from '../../components/icons';
import { toast } from 'sonner';
import { Button, SelectFilter, Pill, Field, FilterButton, inFilter, type Filters, Note, PageHeader, SearchInput, Select, Sheet, SheetHero, SheetRow, SheetSection, Toolbar, cx, listNav, type SheetNav } from '../../components/ui';
import { HALLS, TODAY, bookingCounts, fmtN, firstName, hallFull, roomTerms, useAlloc, type Booking, type Conflict } from '../../data/allocations';
import { useOpen, useTab } from '../hooks';
import { EmptyArea, Grid, Ini, Modal, Person, Radio, St, type C } from './common';
import { useAllocActions } from './actions';
import { LineTabs } from '../inventory/common';

/* One Accept (doc 70, 71, 2026-12-03): the student accepts the offer and the lease together, so a booking is Contracted
   from the start and In residence once they move in. No signing step: no Awaiting signature or Lease not sent views,
   no Send lease, reminders or Mark signed. */
type TabId = 'All' | 'Conflicts' | 'Cancelled';
const TABS: TabId[] = ['All', 'Conflicts', 'Cancelled'];
/* Old tab names in saved links and pins land on the tab that replaced them. */
const LEGACY: Record<string, TabId> = { 'Awaiting signature': 'All', 'Lease not sent': 'All', 'Lease sent': 'All', 'Lease unsigned': 'All', Drafts: 'All', Draft: 'All', Confirmed: 'All', 'Checked in': 'All' };
const unitOf = (b: Booking) => `${b.hall} · ${b.unit}`;
const statusOf = (b: Booking) => (b.cancelled ? 'Cancelled' : b.status);

export function Bookings() {
  const d = useAlloc();
  const { withUndo } = useAllocActions();
  const [raw, setTab] = useTab<TabId>('All');
  const tab: TabId = LEGACY[raw] ?? (TABS.includes(raw) ? raw : 'All');
  const [open, setOpen] = useOpen();
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filters>({ cycle: ['2027/28'] });
  const [resolving, setResolving] = useState<Conflict | null>(null);
  const match = (b: Booking) => (!q || `${b.name} ${b.ref} ${b.unit}`.toLowerCase().includes(q.toLowerCase())) && inFilter(f.hall, hallFull[b.hall]) && inFilter(f.status, b.status);
  const act = d.bookings.filter((b) => !b.cancelled && match(b));
  const cancelled = d.bookings.filter((b) => b.cancelled && match(b));
  /* Counts are the rows each status shows (after search and filters), so the dropdown and the table always agree. */
  const c = { all: act.length, conflicts: d.conflicts.length, cancelled: cancelled.length };
  const sel = d.bookings.find((b) => b.id === open);

  /* Row number, as on Custom fields and Tags: position in the current list, so it survives paging. */
  const no: C<Booking> = { key: 'no', label: 'S.No.', className: 'w-14', render: (b) => <span className="font-mono text-[#737373] tabular-nums">{rows.indexOf(b) + 1}</span> };
  const cols: Record<'All' | 'Cancelled', C<Booking>[]> = {
    All: [
      no,
      { key: 'n', label: 'Resident', render: (b) => <Person name={b.name} /> },
      { key: 'u', label: 'Unit', render: unitOf },
      { key: 't', label: 'Term', render: (b) => <span className="text-gray-500">{b.term}</span> },
      { key: 'l', label: 'Status', render: (b) => <St s={statusOf(b)} /> },
      { key: 'd', label: 'Deposit', render: (b) => b.deposit.startsWith('Paid') ? <Pill tone="green">{b.deposit}</Pill> : <span className="text-gray-500">{b.deposit}</span> },
      { key: 'c', label: 'Accepted', render: (b) => <span className="text-gray-500">{b.created}</span> },
    ],
    Cancelled: [
      no,
      { key: 'n', label: 'Resident', render: (b) => <Person name={b.name} /> },
      { key: 'u', label: 'Unit', render: unitOf },
      { key: 'c', label: 'Cancelled', render: (b) => <span className="text-gray-500">{b.cancelled?.on}</span> },
      { key: 'r', label: 'Reason', render: (b) => b.cancelled?.reason },
      { key: 'm', label: 'Money', render: (b) => <span className="text-gray-500">{b.cancelled?.money}</span> },
    ],
  };
  const rows = tab === 'All' ? act : tab === 'Cancelled' ? cancelled : [];
  const none = bookingCounts(d).all === 0;

  return (
    <>
      <PageHeader icon={FileText} title="Bookings" crumbs={['Allocations']}>
        {/* Bookings come from accepted offers, so no New booking; no page-wide Remind all (2026-12-02). */}
        <Button variant="primary" icon={DownloadSimple} onClick={() => toast.success('Export started', { description: `${fmtN(tab === 'All' ? c.all : rows.length)} bookings · CSV · we’ll email you the file` })}>Export</Button>
      </PageHeader>
      {/* Toolbar, as Offers: search on the left; on the right the view (was the tab strip) as a single-choice dropdown, then the filters. */}
      {!none && (
        <Toolbar right={<>
          <SelectFilter prefix="Status" value={tab} onChange={(v) => setTab(v as typeof tab)} width={240}
            options={[{ value: 'All', meta: fmtN(c.all) }, { value: 'Conflicts', meta: fmtN(c.conflicts) }, { value: 'Cancelled', meta: fmtN(c.cancelled) }]} />
          <FilterButton value={f} onChange={setF} defs={[{ id: 'cycle', label: 'Term', named: true, options: d.cycles.map((x) => x.name) }, { id: 'hall', label: 'Property', options: HALLS.map((h) => hallFull[h]) }, { id: 'status', label: 'Status', options: ['Contracted', 'In residence'] }]} />
        </>}>
          <div className="w-[260px] min-w-[140px] shrink [&>label]:!w-full"><SearchInput value={q} onChange={setQ} placeholder="Search bookings" /></div>
        </Toolbar>
      )}
      {none ? (
        <EmptyArea art="bookings" icon={FileText} title="No bookings yet" sub="Bookings are made when an applicant accepts an offer." />
      ) : tab === 'Conflicts' ? (
        d.conflicts.length === 0 ? (
          <EmptyArea art="conflicts" icon={Check} title="No conflicts" sub="Double bookings show here before anyone is charged." />
        ) : (
          <div className="flex-1 overflow-auto p-5 space-y-4">
            <div className="rounded-lg border border-[#E0243A]/30 bg-white px-3.5 py-2.5 flex gap-2.5">
              <Warning size={16} className="text-[#E0243A] mt-0.5 shrink-0" />
              <div><div className="text-sm font-medium text-[#E0243A]">{d.conflicts.length} {d.conflicts.length === 1 ? 'unit has' : 'units have'} two bookings for the same nights</div><div className="text-xs text-gray-500 mt-0.5">Nothing is charged or sent until you resolve these.</div></div>
            </div>
            {d.conflicts.map((k) => (
              <div key={k.id} className="rounded-xl border border-line bg-white">
                <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#F5F5F5]">
                  <Warning size={16} className="text-[#E0243A] shrink-0" /><div className="min-w-0"><div className="text-sm font-semibold">{k.unit}</div><div className="text-xs text-gray-500">{k.overlap}</div></div>
                  <Button size="sm" className="ml-auto" onClick={() => setResolving(k)}>Resolve</Button>
                </div>
                {[k.a, k.b].map((s, i) => (
                  <div key={s.ref} className={cx('h-[52px] px-4 flex items-center gap-3', i === 0 && 'border-b border-[#F5F5F5]')}>
                    <Ini name={s.name} size={24} />
                    <div><div className="text-sm font-medium">{s.name}</div><div className="font-mono text-xs text-gray-500">{s.note ? `${s.note} · ` : ''}{s.ref}</div></div>
                    <span className="ml-auto text-sm text-ink mr-12">{s.term}</span>
                    <span className="w-28 text-right"><St s={s.status} /></span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-auto">
            {rows.length ? <Grid key={tab} fill cols={cols[tab]} rows={rows} onRow={(b) => setOpen(b.id)} selected={open} />
              : <EmptyArea art={q || f.hall || f.status ? 'noResults' : 'nothingHere'} icon={FileText} title={`No ${tab.toLowerCase()} bookings`} sub={q || f.hall || f.status ? 'Clear the search or filter to see more.' : 'Nothing here right now.'} />}
          </div>
        </div>
      )}
      {sel && <BookingSheet b={sel} nav={listNav(rows, (x) => x.id === open, (x) => setOpen(x.id))} onClose={() => setOpen(null)} withUndo={withUndo} />}
      {resolving && <Resolve k={resolving} onClose={() => setResolving(null)} withUndo={withUndo} />}
    </>
  );
}

/* Prototype dummy detail per booking, stable by id: instalment dates, the deposit protection ref. */
const bkHash = (k: string) => [...k].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Who did a history step: "… by Arjun Mehta", the resident's own steps, or the system. */
const actorOf = (t: string, name: string) => t.match(/\bby ([A-Z][a-z]+ [A-Z][a-z]+)/)?.[1] ?? (/accepted|signed|opened|paid/i.test(t) ? name : 'System');
const green = (s: ReactNode) => <span className="text-[#0B8A4C]">{s}</span>;

/** F2·09: the booking (Figma "Side panel · Booking" 4073:17178: Overview, Lease, Money, History); cancel with the E4 cooling-off path. */
function BookingSheet({ b, onClose, withUndo , nav }: { nav?: SheetNav;  b: Booking; onClose: () => void; withUndo: () => { label: string; onClick: () => void } }) {
  const [cancelling, setCancelling] = useState(false);
  const [after, setAfter] = useState<null | { cooling: boolean; who?: string }>(null);
  const [tab, setTab] = useState<'overview' | 'lease' | 'money' | 'history'>('overview');
  const { weeks, rate } = roomTerms(b.hall, b.room);
  const h = bkHash(b.id);
  const paid = b.deposit.startsWith('Paid');
  const total = rate * weeks;
  const inst = Math.round(total / 3);
  const download = () => toast.success('Lease downloaded', { description: `${b.ref}.pdf` });
  return (
    /* Cancelling is rare and destructive, so it sits in the control bar. */
    <Sheet open onClose={onClose} nav={nav} width={520} title="Booking"
      onDelete={b.cancelled ? undefined : { label: 'Cancel booking', text: 'Cancel booking', icon: Prohibit, onClick: () => setCancelling(true) }}
      footer={b.cancelled ? undefined : <>
        <Button icon={null} onClick={() => toast.success(`Message to ${firstName(b.name)} opened`)}>Message</Button><Button variant="primary" icon={null} onClick={() => toast(`${b.name}’s resident record opens once the tenancy starts`)}>Open resident</Button>
      </>}>
      <SheetHero name={b.name} meta={<>{b.hall} · {b.unit} · <span className="font-mono">{b.ref}</span></>}
        facts={[['Rent', `£${rate} / wk`], ['Deposit', paid ? 'Paid' : 'Due', paid ? 'green' : 'amber'], ['Term', `${weeks} weeks`]]}>
        <St s={statusOf(b)} />
      </SheetHero>
      {after && (
        <div className="mb-5"><Note tone="green" icon={Check} title={`Booking cancelled${after.cooling ? ' · deposit refunded £250' : ''}`}>
          {`${b.hall} ${b.unit} is back in search.`}
        </Note></div>
      )}
      {b.cancelled && <div className="mb-5"><Note tone="red" icon={Prohibit} title={`Cancelled ${b.cancelled.on}`}>{b.cancelled.reason} · {b.cancelled.money}</Note></div>}
      <div className="-mx-5 mb-5">
        <LineTabs value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'lease', label: 'Lease' }, { id: 'money', label: 'Money' }, { id: 'history', label: 'History' }]} />
      </div>
      {tab === 'overview' && <>
        <SheetSection title="Lease" rows={[['Accepted', green(`${b.created} · with the offer`)]]} />
        <SheetSection title="Room" rows={[['Unit', `${b.unit} · ${hallFull[b.hall]}`], ['Room type', b.room], ['Term', b.term]]} />
        <SheetSection title="Money" rows={[['Rent', `£${rate} / wk · 3 instalments`], ['Deposit', paid ? green(`£250 · paid ${b.created}`) : 'Due £250']]} />
      </>}
      {tab === 'lease' && <>
        <SheetSection title="Lease" rows={[['Template', `${b.hall} ${weeks} weeks · 2027/28`], ['Term', b.term], ['Break clause', 'None · fixed term']]} />
        <SheetSection title="Accepted" rows={[[firstName(b.name), green(`${b.created} · with the offer, on the offer page`)]]} />
        <SheetSection title="Files">
          <SheetRow title={`lease-${b.unit}.pdf`} sub={`PDF · ${180 + (h % 60)} KB`} end={<Button size="sm" icon={null} onClick={download}>Download</Button>} />
        </SheetSection>
      </>}
      {tab === 'money' && <>
        <SheetSection title="Rent" rows={[['Rent', `£${rate} / wk`], ['Total', `£${fmtN(total)} · ${weeks} weeks`], ['Plan', '3 instalments']]} />
        <SheetSection title="Instalments · 3">
          {['20 Sep', '6 Jan', '21 Apr'].map((d, i) => <SheetRow key={d} title={`Instalment ${i + 1}`} sub={`£${fmtN(inst)} · due ${d}`} end={<Pill tone="grey">Upcoming</Pill>} />)}
        </SheetSection>
        <SheetSection title="Deposit" rows={[['Amount', '£250'], ['Paid', paid ? green(`${b.created} · card`) : 'Not yet'], ['Protected', paid ? `DPS · ref ${4000 + (h % 999)}-${100 + (h % 899)}` : '—']]} />
      </>}
      {tab === 'history' && (
        <SheetSection title="History">
          {b.history.map((x, i) => { const who = actorOf(x.t, b.name); return <SheetRow key={i} title={x.t} sub={`${x.when}${x.sub ? ` · ${x.sub}` : ''}`} lead={<Ini name={who} size={24} />} />; })}
        </SheetSection>
      )}
      {cancelling && <CancelBooking b={b} onClose={() => setCancelling(false)} onDone={(r) => { setCancelling(false); setAfter(r); }} withUndo={withUndo} />}
    </Sheet>
  );
}

/** E4: cancel inside the 14-day cooling-off period refunds the deposit; the unit goes back in search. */
function CancelBooking({ b, onClose, onDone, withUndo }: { b: Booking; onClose: () => void; onDone: (r: { cooling: boolean }) => void; withUndo: () => { label: string; onClick: () => void } }) {
  const up = useAlloc((s) => s.up);
  const cooling = b.status === 'Contracted';
  const [reason, setReason] = useState('Withdrew · private housing');
  const busy = useRef(false);
  const cancel = () => {
    if (busy.current) return; busy.current = true;
    const undo = withUndo();
    up((x) => ({ bookings: x.bookings.map((y) => (y.id === b.id ? { ...y, cancelled: { on: TODAY, reason, money: cooling && b.deposit.startsWith('Paid') ? 'Deposit refunded £250' : 'Nothing paid', cooling }, history: [{ t: `Booking cancelled · ${reason}`, when: `${TODAY} 10:44`, sub: cooling ? 'inside the cooling-off period · deposit refunded' : undefined }, ...y.history] } : y))}));
    toast(`${b.name}’s booking cancelled`, { description: `${b.hall} ${b.unit} is back in search`, action: undo });
    onDone({ cooling });
  };
  return (
    <Modal open onClose={onClose} icon={Prohibit} title={`Cancel ${b.name}’s booking`} width={520}
      sub={`${b.hall} · ${b.unit} · ${b.term}. The lease is voided and ${firstName(b.name)} is emailed.`}
      footer={<><Button onClick={onClose}>Keep booking</Button><Button variant="danger" icon={null} onClick={cancel}>Cancel booking</Button></>}>
      {cooling && <div className="mb-3"><Note tone="green" icon={Check} title="Inside the cooling-off period">Accepted less than 14 days ago · the £250 deposit is refunded in full.</Note></div>}
      <div className="space-y-2">{['Withdrew · private housing', 'Didn’t meet study offer', 'Duplicate booking', 'Moved to another unit', 'Other'].map((r) => <Radio key={r} checked={reason === r} onChange={() => setReason(r)} title={r} />)}</div>
    </Modal>
  );
}

/** Move one resident of a double-booked unit to a free unit; the conflict goes away. */
function Resolve({ k, onClose, withUndo }: { k: Conflict; onClose: () => void; withUndo: () => { label: string; onClick: () => void } }) {
  const up = useAlloc((s) => s.up);
  const [who, setWho] = useState<'a' | 'b'>(k.b.note ? 'b' : 'a');
  const hall = k.unit.split(' · ')[0];
  const units = hall === 'Collingwood' ? ['3.2.D', '3.3.A', '2.4.C'] : ['4.2.D', '4.3.A', '3.1.B'];
  const [unit, setUnit] = useState(units[0]);
  const busy = useRef(false);
  const side = k[who];
  return (
    <Modal open onClose={onClose} tone="amber" icon={ArrowsLeftRight} title={`Resolve ${k.unit}`} width={540}
      sub={`${k.overlap}. Their deposit, lease and history move with them.`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => {
        if (busy.current) return; busy.current = true;
        const undo = withUndo();
        up((x) => ({ conflicts: x.conflicts.filter((y) => y.id !== k.id), bookings: x.bookings.map((y) => (y.name === side.name && !y.cancelled ? { ...y, unit, history: [{ t: `Moved from ${k.unit.split(' · ')[1]} to ${unit}`, when: `${TODAY} 10:44`, sub: 'double booking resolved by Arjun Mehta' }, ...y.history] } : y)) }));
        toast.success(`${side.name} moved to ${hall} · ${unit}`, { description: `${k.unit} has one booking again · ${firstName(side.name)} has been emailed`, action: undo });
        onClose();
      }}>Move {firstName(side.name)}</Button></>}>
      <div className="text-xs font-medium text-gray-500 mb-2">Who moves</div>
      <div className="space-y-2">{(['a', 'b'] as const).map((s) => <Radio key={s} checked={who === s} onChange={() => setWho(s)} title={`${k[s].name}${k[s].note ? ` · ${k[s].note}` : ''}`} sub={`${k[s].ref} · ${k[s].term} · ${k[s].status.toLowerCase()}`} />)}</div>
      <div className="mt-3"><Field label="Move to"><Select value={unit} onChange={(e) => setUnit(e.target.value)}>{units.map((u) => <option key={u} value={u}>{hall} · {u} · free for the whole term</option>)}</Select></Field></div>
    </Modal>
  );
}


