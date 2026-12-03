import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus, DotsThree, HourglassMedium, PaperPlaneTilt, Tray } from '../../components/icons';
import { toast } from 'sonner';
import { Button, SelectFilter, Field, FilterButton, inFilter, type Filters, Note, PageHeader, Pager, SearchInput, Select, Sheet, SheetHero, SheetRow, SheetSection, Toolbar, cx, listNav, type SheetNav } from '../../components/ui';
import { HALLS, TODAY, addDays, fmtLeft, fmtN, hallFull, offerCounts, roomTerms, useAlloc, type Booking, type Offer } from '../../data/allocations';
import { useOpen, useTab } from '../hooks';
import { EmptyArea, Foot, Grid, Ini, Person, St, type C } from './common';
import { useAllocActions } from './actions';
import { EditLink, LineTabs, Menu, Modal } from '../inventory/common';

type TabId = 'Recent' | 'Open' | 'Accepted' | 'Declined' | 'Lapsed';
const LEGACY: Record<string, TabId> = { Sent: 'Open', Expired: 'Lapsed', Waitlist: 'Open' }; // the waitlist is out for now (2026-12-02)
const ST: Record<Offer['status'], string> = { open: 'Open', accepted: 'Accepted', declined: 'Declined', lapsed: 'Lapsed' };
const unitOf = (o: { hall: string; unit: string }) => `${o.hall} · ${o.unit}`;
const PAGE = 25;
/** Generated rows have ids starting with g; the design's rows stay on top. */
const isGen = (o: Offer) => o.id.startsWith('g');

export function Offers() {
  const d = useAlloc();
  const nav = useNavigate();
  const { withUndo } = useAllocActions();
  const [raw, setTab] = useTab<TabId>('Open');
  const tab: TabId = LEGACY[raw] ?? (['Recent', 'Open', 'Accepted', 'Declined', 'Lapsed'].includes(raw) ? raw : 'Open');
  const [open, setOpen] = useOpen();
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filters>({ cycle: ['2027/28'] });
  const c = offerCounts(d);
  const liveCycle = d.cycles.find((x) => x.status === 'open')?.name ?? '2027/28';
  const match = (x: { name: string; hall: string; cycle?: string }) => (!q || x.name.toLowerCase().includes(q.toLowerCase())) && inFilter(f.hall, hallFull[x.hall]) && inFilter(f.cycle, x.cycle ?? liveCycle);
  const rowsFor = (s: Offer['status']) => d.offers.filter((o) => o.status === s && match(o));
  const [page, setPage] = useState(0);
  const recent = d.recent.map((id) => d.offers.find((o) => o.id === id)).filter((o): o is Offer => !!o && match(o)).filter((o, i, a) => a.indexOf(o) === i);
  const sel = d.offers.find((o) => o.id === open);
  const booking = (name: string) => d.bookings.find((b) => b.name === name && !b.cancelled);
  const openBooking = (name: string) => { const b = booking(name); nav(b ? `/allocations/bookings?open=${b.id}` : '/allocations/bookings'); };

  const remindOne = (o: Offer) => {
    d.up((x) => ({ offers: x.offers.map((y) => (y.id === o.id ? { ...y, reminders: y.reminders + 1, next: 'Reminder sent today' } : y)) }));
    toast.success(`Reminder sent to ${o.name}`, { description: `${o.hall} ${o.unit} · expires ${o.expires ?? 'soon'}` });
  };
  const extend = (o: Offer) => {
    d.up((x) => ({ offers: x.offers.map((y) => (y.id === o.id ? { ...y, expires: addDays(y.expires ?? '', 2), leftH: (y.leftH ?? 0) + 48 } : y)) }));
    toast.success(`${o.name}’s offer extended by 2 days`, { description: `Now expires ${addDays(o.expires ?? '', 2)} · ${o.name.split(' ')[0]} has been emailed` });
  };
  const accept = (o: Offer) => {
    const undo = withUndo();
    const exist = booking(o.name);
    const id = exist?.id ?? `b${Date.now()}`;
    /* One Accept (doc 70, 71): the offer and the lease are accepted together, so the booking is Contracted straight away. */
    const b: Booking = { id, ref: `BKG-2027-00${4900 + d.bookings.length}`, name: o.name, hall: o.hall, room: o.room, unit: o.unit, term: '19 Sep 2027 – 9 Sep 2028', status: 'Contracted', deposit: 'Paid £250', created: TODAY,
      history: [{ t: 'Offer and lease accepted · deposit paid £250', when: `${TODAY} 10:46` }, { t: 'Booking contracted', when: `${TODAY} 10:46`, sub: 'automatic' }, { t: `Offer email sent to ${o.name.split(' ')[0]}`, when: `${o.sent} 10:42` }] };
    d.up((x) => ({
      offers: x.offers.map((y) => (y.id === o.id ? { ...y, status: 'accepted', accepted: TODAY, deposit: 'Paid £250', next: 'Booking contracted', recent: true } : y)),
      recent: [o.id, ...x.recent.filter((r) => r !== o.id)],
      bookings: [b, ...x.bookings.filter((y) => y.id !== id)],
      apps: x.apps.map((a) => (a.name === o.name && a.status === 'allocated' ? { ...a, offer: 'Accepted' } : a)),
      cycles: x.cycles.map((cy) => (cy.status === 'open' ? { ...cy, accepted: (cy.accepted ?? 0) + 1 } : cy)),
    }));
    toast.success(`${o.name} accepted ${o.hall} ${o.unit} · booking contracted`, { action: { label: 'Open booking', onClick: () => nav(`/allocations/bookings?open=${id}`) }, cancel: { label: 'Undo', onClick: undo.onClick } });
  };
  /** E2: the offer lapses and the unit goes back in search. */
  const lapse = (o: Offer) => {
    const undo = withUndo();
    d.up((x) => ({
      offers: x.offers.map((y) => (y.id === o.id ? { ...y, status: 'lapsed' as const, lapsed: TODAY, leftH: undefined, wentTo: 'Back in search', next: 'No reply in 5 days · unit back in search', recent: true } : y)),
      recent: [o.id, ...x.recent.filter((id) => id !== o.id)],
    }));
    toast(`${o.name.split(' ')[0]}’s offer lapsed · ${o.hall} ${o.unit} is back in search`, { action: undo });
    setOpen(null);
  };
  const decline = (o: Offer, reason: string) => {
    const undo = withUndo();
    d.up((x) => ({
      offers: x.offers.map((y) => (y.id === o.id ? { ...y, status: 'declined' as const, declined: TODAY, reason, leftH: undefined, unitNow: 'Back in search', next: `${reason} · unit back in search`, recent: true } : y)),
      recent: [o.id, ...x.recent.filter((id) => id !== o.id)],
      apps: x.apps.map((a) => (a.name === o.name && a.status === 'allocated' ? { ...a, offer: 'Declined' as const } : a)),
    }));
    toast(`${o.name} declined ${o.hall} ${o.unit}`, { description: 'The unit is back in search', action: undo });
    setOpen(null);
  };
  const offerAgain = (o: Offer) => {
    d.up((x) => ({ offers: x.offers.map((y) => (y.id === o.id ? { ...y, status: 'open' as const, sent: TODAY, expires: '1 Nov 17:00', leftH: 120, reminders: 0, lapsed: undefined, wentTo: undefined, next: 'Offered again · from the lapsed list', recent: true } : y)), recent: [o.id, ...x.recent.filter((id) => id !== o.id)] }));
    toast.success(`New offer sent to ${o.name}`, { description: `${o.hall} · ${o.room} · expires in 5 days` });
  };

  const cols: Record<TabId, C<Offer>[]> = {
    Recent: [
      { key: 'n', label: 'Applicant', render: (o) => <Person name={o.name} /> },
      { key: 'u', label: 'Unit', render: (o) => unitOf(o) },
      { key: 's', label: 'Status', render: (o) => <St s={ST[o.status]} /> },
      { key: 'x', label: 'What happened next', render: (o) => <span className="text-gray-500">{o.next ?? '—'}</span> },
    ],
    Open: [
      { key: 'n', label: 'Applicant', render: (o) => <Person name={o.name} /> },
      { key: 'u', label: 'Unit', render: (o) => unitOf(o) },
      { key: 's', label: 'Sent', render: (o) => <span className="text-gray-500">{o.sent}</span> },
      { key: 'e', label: 'Expires', render: (o) => <span className="text-gray-500">{o.expires}</span> },
      /* Status, not a live countdown (2026-11-23): the row reads only what the list API returns; time left is in the side panel. */
      { key: 'st', label: 'Status', render: (o) => <St s={ST[o.status]} /> },
      { key: 'r', label: 'Reminders', render: (o) => <span className="text-gray-500">{o.reminders ? `${o.reminders} sent` : 'None yet'}</span> },
      /* Row actions in a ⋯ menu (2026-12-02), the same bordered button as All properties. */
      { key: 'a', label: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (o) => (
        <Menu width={180} trigger={() => <button type="button" aria-label={`More for ${o.name}’s offer`} className="size-8 rounded-lg border border-[#E5E5E5] bg-white hover:bg-[#F5F5F5] inline-flex items-center justify-center text-[#404040]"><DotsThree size={16} strokeWidth={1.75} /></button>}
          items={[{ label: 'Send reminder', icon: PaperPlaneTilt, onClick: () => remindOne(o) }, { label: 'Extend 2 days', icon: CalendarPlus, onClick: () => extend(o) }]} />
      ) },
    ],
    Accepted: [
      { key: 'n', label: 'Applicant', render: (o) => <Person name={o.name} /> },
      { key: 'u', label: 'Unit', render: (o) => unitOf(o) },
      { key: 'd', label: 'Accepted', render: (o) => <span className="text-gray-500">{o.accepted}</span> },
      { key: 'p', label: 'Deposit', render: (o) => <span className="text-[#0B8A4C]">{o.deposit}</span> },
      { key: 'l', label: 'Booking', render: (o) => <St s={booking(o.name)?.status ?? o.booking ?? 'Contracted'} /> },
      { key: 'a', label: '', className: 'text-right', render: (o) => <Button size="sm" onClick={(e) => { e.stopPropagation(); openBooking(o.name); }}>Open booking</Button> },
    ],
    Declined: [
      { key: 'n', label: 'Applicant', render: (o) => <Person name={o.name} /> },
      { key: 'u', label: 'Unit', render: (o) => unitOf(o) },
      { key: 'd', label: 'Declined', render: (o) => <span className="text-gray-500">{o.declined}</span> },
      { key: 'r', label: 'Their reason', render: (o) => o.reason },
      { key: 'x', label: 'The unit now', render: (o) => <span className={cx(o.unitNow?.startsWith('Offered') ? 'text-ink' : 'text-gray-500')}>{o.unitNow}</span> },
    ],
    Lapsed: [
      { key: 'n', label: 'Applicant', render: (o) => <Person name={o.name} /> },
      { key: 'u', label: 'Unit', render: (o) => unitOf(o) },
      { key: 'd', label: 'Lapsed', render: (o) => <span className="text-gray-500">{o.lapsed}</span> },
      { key: 'r', label: 'Reminders', render: (o) => <span className="text-gray-500">{o.reminders} sent</span> },
      { key: 'x', label: 'The unit now', render: (o) => <span className="text-gray-500">{o.wentTo}</span> },
      { key: 'a', label: '', className: 'text-right', render: (o) => <Button size="sm" icon={PaperPlaneTilt} onClick={(e) => { e.stopPropagation(); offerAgain(o); }}>Offer again</Button> },
    ],
  };
  const rows = tab === 'Recent' ? recent : tab === 'Open' ? rowsFor('open').sort((a, b) => +isGen(a) - +isGen(b) || (a.leftH ?? 0) - (b.leftH ?? 0)) : rowsFor(tab.toLowerCase() as Offer['status']);
  useEffect(() => setPage(0), [tab, rows.length]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);
  const noOffers = c.open + c.accepted + c.declined + c.lapsed === 0;
  return (
    <>
      {/* No page-wide Send reminders button (2026-12-02). */}
      <PageHeader icon={PaperPlaneTilt} title="Offers" crumbs={['Allocations']} />
      {/* Toolbar: search on the left; on the right the view (was the tab strip) as a single-choice dropdown, then the filters. */}
      {!noOffers && (
        <Toolbar right={<>
          <SelectFilter prefix="Status" value={tab} onChange={(v) => setTab(v as TabId)} width={220}
            options={[{ value: 'Recent' }, { value: 'Open', meta: fmtN(c.open) }, { value: 'Accepted', meta: fmtN(c.accepted) }, { value: 'Declined', meta: fmtN(c.declined) }, { value: 'Lapsed', meta: fmtN(c.lapsed) }]} />
          <FilterButton value={f} onChange={setF} defs={[{ id: 'cycle', label: 'Term', named: true, options: d.cycles.map((x) => x.name) }, { id: 'hall', label: 'Property', options: HALLS.map((h) => hallFull[h]) }]} />
        </>}>
          <div className="w-[260px] min-w-[140px] shrink [&>label]:!w-full"><SearchInput value={q} onChange={setQ} placeholder="Search offers" /></div>
        </Toolbar>
      )}
      {noOffers ? (
        <EmptyArea art="offers" icon={PaperPlaneTilt} title="No offers yet" sub="Offers are made when you allocate a unit.">
          <Button variant="primary" icon={Tray} onClick={() => nav('/allocations/applications?tab=To%20review')}>Open applications</Button>
        </EmptyArea>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-auto">
            {rows.length ? <Grid key={tab} fill numberFrom={page * PAGE + 1} cols={cols[tab]} rows={shown} onRow={(o) => setOpen(o.id)} selected={open} /> : <EmptyArea art={q || f.hall || (f.cycle?.length !== 1 || f.cycle[0] !== liveCycle) ? 'noResults' : 'nothingHere'} icon={PaperPlaneTilt} title={`No ${tab.toLowerCase()} offers`} sub={q || f.hall || (f.cycle?.length !== 1 || f.cycle[0] !== liveCycle) ? 'Clear the search or filter to see more.' : 'Nothing here right now.'} />}
          </div>
          <Foot right={pages > 1 && <Pager pages={pages} page={page} onPage={setPage} />}>{pages > 1 && `Showing ${shown.length} of ${fmtN(rows.length)} entries`}</Foot>
        </div>
      )}
      {sel && <OfferSheet o={sel} nav={listNav(shown, (x) => x.id === open, (x) => setOpen(x.id))} onClose={() => setOpen(null)} onAccept={() => accept(sel)} onLapse={() => lapse(sel)} onDecline={(r) => decline(sel, r)} onExtend={() => extend(sel)} onBooking={() => openBooking(sel.name)} onOfferAgain={() => { offerAgain(sel); setOpen(null); }} />}
    </>
  );
}

/** The offer (Figma "Side panel · Offer" 4073:17183): Overview and Activity tabs. Decline records a reason in place. */
function OfferSheet({ o, onClose, onAccept, onLapse, onDecline, onExtend, onBooking, onOfferAgain, nav }: { nav?: SheetNav; onOfferAgain: () => void;  o: Offer; onClose: () => void; onAccept: () => void; onLapse: () => void; onDecline: (r: string) => void; onExtend: () => void; onBooking: () => void }) {
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('Chose another operator');
  const [tab, setTab] = useState<'overview' | 'activity'>('overview');
  const { rate } = roomTerms(o.hall, o.room);
  const left = o.leftH ?? 99;
  const first = o.name.split(' ')[0];
  const events: { who: string; t: string; when: string }[] = [
    ...(o.lapsed ? [{ who: 'System', t: `The offer lapsed${o.wentTo ? ` · ${o.unit} went to ${o.wentTo}` : ''}`, when: o.lapsed }] : []),
    ...(o.declined ? [{ who: o.name, t: `${o.name} declined · ${o.reason ?? 'no reason given'}`, when: o.declined }] : []),
    ...(o.accepted ? [{ who: o.name, t: `${o.name} accepted${o.deposit ? ` · deposit ${o.deposit.toLowerCase()}` : ''}`, when: o.accepted }] : []),
    ...Array.from({ length: o.reminders }, (_, i) => ({ who: 'System', t: `Reminder ${o.reminders - i} sent by email`, when: o.sent })),
    ...(o.status !== 'open' || o.reminders ? [{ who: o.name, t: `${o.name} opened the offer`, when: o.sent }] : []),
    { who: 'Arjun Mehta', t: 'Arjun Mehta sent the offer', when: o.sent },
  ];
  return (
    /* Read-only record (2026-11-19): letting it lapse sits in the control bar; the footer holds the two outcomes;
       extending is an action on the Offer section; recording a decline asks for the reason in a centred modal. */
    <Sheet open onClose={onClose} nav={nav} width={520} title="Offer"
      onDelete={o.status === 'open' ? { label: 'Let it lapse', text: 'Let lapse', icon: HourglassMedium, onClick: onLapse } : undefined}
      footer={o.status === 'open' ? <>
        <Button icon={null} onClick={() => setDeclining(true)}>Declined</Button>
        <Button variant="primary" icon={null} onClick={() => { onAccept(); onClose(); }}>Mark accepted</Button>
      </> : o.status === 'accepted' ? <Button variant="primary" icon={null} onClick={onBooking}>Open booking</Button> : o.status === 'lapsed' ? <Button variant="primary" icon={null} onClick={onOfferAgain}>Offer again</Button> : undefined}>
      <Modal open={declining} onClose={() => setDeclining(false)} title={`Record ${first}’s decline`} width={440}
        footer={<><Button onClick={() => setDeclining(false)}>Cancel</Button><Button variant="danger" icon={null} onClick={() => { setDeclining(false); onDecline(reason); }}>Record decline</Button></>}>
        <Field label="Their reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{['Chose another operator', 'Too expensive', 'Living at home', 'Wanted a different property', 'No reason given'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
      </Modal>
      <SheetHero name={o.name} meta={`${hallFull[o.hall]} · ${o.unit}`}
        facts={o.status === 'open'
          ? [['Expires', o.leftH !== undefined ? `${fmtLeft(o.leftH)} left` : o.expires ?? '—', left < 24 ? 'red' : left < 72 ? 'amber' : undefined], ['Rent', `£${rate} / wk`], ['Room type', o.room]]
          : [['Sent', o.sent], ['Rent', `£${rate} / wk`], ['Room type', o.room]]}>
        <St s={ST[o.status]} />
      </SheetHero>
      {o.status === 'open' && left < 24 && <div className="mb-5"><Note tone="red" icon={HourglassMedium} title={`Expires in ${fmtLeft(o.leftH ?? 0)}`}>Lapses at {o.expires?.split(' ').slice(-1)[0]} if {first} doesn’t reply.</Note></div>}
      <div className="-mx-5 mb-5">
        <LineTabs value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'activity', label: 'Activity' }]} />
      </div>
      {tab === 'overview' && <>
        <SheetSection title="Offer" action={o.status === 'open' ? <EditLink onClick={onExtend}>Extend 2 days</EditLink> : undefined} rows={[['Sent', `${o.sent} · by email`],
          ...(o.status === 'open' ? [['Expires', <span className={left < 24 ? 'text-[#DC2626]' : left < 72 ? 'text-[#B45309]' : undefined}>{`${o.expires ?? '—'} · ${fmtLeft(o.leftH ?? 0)} left`}</span>] as [string, ReactNode], ['Reminder', o.reminders ? `${o.reminders} sent` : 'None yet'] as [string, string]] : []),
          ...(o.accepted ? [['Accepted', `${o.accepted} · deposit ${o.deposit?.toLowerCase()}`] as [string, string]] : []), ...(o.declined ? [['Declined', `${o.declined} · ${o.reason}`] as [string, string], ['The unit now', o.unitNow ?? '—'] as [string, string]] : []),
          ...(o.lapsed ? [['Lapsed', o.lapsed] as [string, string], ['Unit went to', o.wentTo ?? '—'] as [string, string]] : [])]} />
        <SheetSection title="Room" rows={[['Unit', `${hallFull[o.hall]} · ${o.unit}`], ['Room type', o.room]]} />
      </>}
      {tab === 'activity' && (
        <SheetSection title="Activity">
          {events.map((e, i) => <SheetRow key={i} lead={<Ini name={e.who} size={24} />} title={e.t} sub={e.when} />)}
        </SheetSection>
      )}
    </Sheet>
  );
}


