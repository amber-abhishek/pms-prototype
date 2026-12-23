import { FooterZone } from '../../components/headerCtx';
import { Fragment, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Buildings, Clock, Globe, GraduationCap, Megaphone, PaperPlaneTilt, PencilSimple, Plus, Siren, X } from '../../components/icons';
import { toast } from 'sonner';
import { useDb } from '../../data/store';
import { HALLS, MOVE_IN_BODY, audienceCount, useRms, type Notice } from '../../data/residents';
import { Avatar, Button, DL, Empty, Field, FilterButton, inFilter, type Filters, Input, Note, Pill, Select, Sheet, Table, Tabs, Textarea, Toolbar, SheetHero, SheetRow, SheetSection, cx, listNav, type SheetNav } from '../../components/ui';
import { Dialog as UIDialog, DialogContent, DialogTitle } from '../../components/shadcn/dialog';
import { ACard, EditLink, LineTabs } from '../inventory/common';
import { Modal, RHeader, undoToast, useOnce } from './kit';
import { useTab } from '../hooks';
import { useSetup } from '../../data/setup';
import { DateTimeField, fmtDateTime, type DateTime } from '../../components/DateTimeField';
import { utc } from '../../components/DateRangePicker';

const statusPill = (n: Notice) =>
  n.urgent && n.status === 'Sent' ? <Pill tone="red" icon={Siren}>Urgent</Pill>
    : n.status === 'Sent' ? <Pill tone="green" icon={PaperPlaneTilt}>Sent</Pill>
      : n.status === 'Scheduled' ? <Pill tone="blue" icon={Clock}>Scheduled</Pill>
        : n.status === 'Ended' ? <Pill tone="purple">Ended</Pill>
          : <Pill tone="grey" icon={PencilSimple}>Draft</Pill>;

/* RMS PRD R6.5 list fields. The seed has no poster, end time or delivery report yet, so these are dummy values. */
const POSTERS = ['Arjun Mehta', 'Sam Turner', 'Kemi Ade', 'Rosa Lind'];
const seedNo = (n: Notice) => [...n.id].reduce((a, c) => a + c.charCodeAt(0), 0);
const postedBy = (n: Notice) => (n.id.startsWith('nn') ? 'Arjun Mehta' : POSTERS[seedNo(n) % POSTERS.length]);
/** When it stops showing: ended notices a few days after they went out, live ones later in the month. */
const endsOf = (n: Notice): string | undefined => {
  if (n.status === 'Draft') return undefined;
  if (n.ends) return n.ends.split(',')[0].replace(/^\w{3} /, '');
  if (n.status === 'Ended') { const d = parseInt((n.when ?? '').split(' ')[1] ?? '1', 10); const m = (n.when ?? '').includes('Aug') ? 'Aug' : 'Sep'; return m === 'Aug' && d + 4 > 31 ? `${d + 4 - 31} Sep` : `${d + 4} ${m}`; }
  return ['19 Sep', '26 Sep', '30 Sep'][seedNo(n) % 3];
};
/** Email delivery from Engage: [delivered, bounced]. Nothing until it has gone out. */
const delivery = (n: Notice): [number, number] | undefined => {
  if (n.status !== 'Sent' && n.status !== 'Ended') return undefined;
  const bounced = seedNo(n) % 3 === 0 ? 0 : Math.max(1, Math.round(n.count * 0.004));
  return [n.count - bounced, bounced];
};

const audienceOf = (hall: string, group: string) => `${hall} · ${group === 'All residents' ? 'all residents' : group.toLowerCase()}`;

/* ---------------- List: 3014, 3122 (empty), 3212 ---------------- */
type Tab = 'All' | 'Sent' | 'Scheduled' | 'Ended' | 'Drafts';
export function NoticesList() {
  const [sp, setSp] = useSearchParams();
  const open = sp.get('open');
  const setOpen = (id: string | null) => setSp((p) => { const x = new URLSearchParams(p); if (id) x.set('open', id); else x.delete('open'); return x; }, { replace: !id });
  const notices = useRms((s) => s.notices);
  const nav = useNavigate();
  const [tab, setTab] = useTab<Tab>('All');
  const [f, setF] = useState<Filters>({});
  const inHall = notices.filter((n) => inFilter(f.hall, n.hall));
  const st: Record<Tab, Notice['status'] | null> = { All: null, Sent: 'Sent', Scheduled: 'Scheduled', Ended: 'Ended', Drafts: 'Draft' };
  /* Mercury-style date order: scheduled first (soonest on top), then sent (newest first), drafts last. */
  const rank = (n: Notice) => (n.status === 'Scheduled' ? 0 : n.status === 'Sent' ? 1 : n.status === 'Ended' ? 2 : 3);
  const rows = inHall.filter((n) => !st[tab] || n.status === st[tab]).map((n, i) => ({ n, i })).sort((a, b) => rank(a.n) - rank(b.n) || a.i - b.i).map((x) => x.n);
  const openN = notices.find((x) => x.id === open);
  if (openN?.status === 'Draft') return <Navigate to={`/residents/notices/${openN.id}`} replace />;
  const c = (t: Tab) => inHall.filter((n) => !st[t] || n.status === st[t]).length;
  return (
    <>
      <RHeader icon={Megaphone} crumbs={[['Residents']]} title="Notices">
        <Button variant="primary" icon={Plus} onClick={() => nav('/residents/notices/new')}>Post a notice</Button>
      </RHeader>
      {notices.length > 0 && (
        /* Filters first, the tabs at the right edge (2026-11-23: every toolbar with filters). */
        <Toolbar right={<FilterButton value={f} onChange={setF} defs={[{ id: 'hall', label: 'Property', options: HALLS }]} />}>
          <Tabs value={tab} onChange={setTab} tabs={(['All', 'Sent', 'Scheduled', 'Ended', 'Drafts'] as Tab[]).map((t) => ({ id: t, label: t, count: c(t) }))} />
        </Toolbar>
      )}
      <Table fill rows={rows} selected={open ?? undefined} group={{ label: 'Date', get: (n) => (n.status === 'Draft' ? 'Drafts' : n.when?.split(',')[0] ?? '') }} onRow={(n) => (n.status === 'Draft' ? nav(`/residents/notices/${n.id}`) : setOpen(n.id))}
        empty={<Empty art="notices" icon={Megaphone} title={notices.length ? `No ${tab.toLowerCase()} notices` : 'No notices yet'} sub="Tell residents about outages, fire drills and events."
          action={<div className="flex gap-2"><Button variant="primary" icon={Plus} onClick={() => nav('/residents/notices/new')}>Post a notice</Button><Button onClick={() => nav('/residents/notices/new?template=move-in')}>Use a template</Button></div>} />}
        cols={[
          { key: 't', label: 'Notice', className: 'max-w-[240px]', render: (n) => <span className="block truncate font-medium" title={n.title}>{n.title}</span> },
          { key: 'a', label: 'Send to', className: 'max-w-[180px]', render: (n) => <span className="block truncate text-gray-500" title={n.audience}>{n.audience}</span> },
          { key: 'n', label: 'Reaches', className: 'w-[96px]', render: (n) => n.count.toLocaleString('en-GB') },
          { key: 'p', label: 'Posted by', className: 'w-[148px]', render: (n) => n.status === 'Draft' ? <span className="text-gray-400">—</span> : <span className="flex items-center gap-2 min-w-0"><Avatar name={postedBy(n)} size={20} /><span className="truncate">{postedBy(n)}</span></span> },
          { key: 'e', label: 'Ends', className: 'w-[112px] whitespace-nowrap', render: (n) => endsOf(n) ?? <span className="text-gray-400">—</span> },
          { key: 's', label: 'Status', className: 'w-[120px]', render: statusPill },
          { key: 'm', label: 'Email', className: 'w-[216px] whitespace-nowrap', render: (n) => { const d = delivery(n); return d ? <span>{d[0].toLocaleString('en-GB')} delivered{d[1] > 0 && <span className="text-[#737373]"> · {d[1]} bounced</span>}</span> : <span className="text-gray-400">—</span>; } },
        ]} />
      {openN && <NoticeSheet key={openN.id} n={openN} nav={listNav(rows.filter((x) => x.status !== 'Draft'), (x) => x.id === openN.id, (x) => setOpen(x.id))} onClose={() => setOpen(null)} />}
    </>
  );
}

/* ---------------- Detail router: draft → compose, else report ---------------- */
export function NoticePage() {
  const { id } = useParams();
  const n = useRms((s) => s.notices.find((x) => x.id === id));
  /* Writing a notice is a centred dialog over the list, not a page of its own. */
  /* The list route renders this too, with no id, so opening a draft keeps the list mounted and scrolled (2026-11-29). */
  if (!id) return <><NoticesList />{null}</>;
  if (id === 'new') return <><NoticesList /><Compose key="new" /></>;
  if (!n) return <Navigate to="/residents/notices" replace />;
  return n.status === 'Draft' ? <><NoticesList /><Compose key={n.id} draft={n} /></> : <Navigate to={`/residents/notices?open=${n.id}`} replace />;
}

/* ---------------- Compose: 3015, 3016, 3210, 3211 ---------------- */
const preview = (s: string) => s.replace(/\{first name\}/g, 'Amira').replace(/\{arrival slot\}/g, '\u000110:00–12:00\u0001').replace(/\{room\}/g, '1.4.A');

/* Post a notice (RMS PRD R6.1, Figma 4383:21451): where it goes and how many it reaches, the notice itself, when it
   shows, and who it's posted as; a portal and email preview on the right. Every notice shows in the portal and is emailed. */
type SendTo = 'A hall, block or floor' | 'A campus' | 'All halls';
const CAMPUSES: Record<string, number> = { 'Durham City': 1860, 'Queen’s Campus': 1033 };
const WHERE_IN = ['Whole property', 'Block C', 'Block D'];
const STARTS = ['Now', 'Tomorrow, 09:00', 'Mon 21 Sep, 09:00'];
/** The prototype's today (Mon 14 Sep 2026), so the calendar opens on the seed's dates. */
const TODAY_PROTO = utc(2026, 8, 14);
/** "Posted as": the property's desk name from Setup › Desks and contacts, else "<short> desk". */
const deskOf = (hall: string) => useSetup.getState().desks[hall]?.name.trim() || `${hall.replace(' College', '')} desk`;
function Compose({ draft }: { draft?: Notice }) {
  const [sp] = useSearchParams();
  const tpl = sp.get('template') === 'move-in';
  const nav = useNavigate();
  const { patch, update } = useRms();
  const { patch: patchDb, log } = useDb();
  const once = useOnce();
  /* The customer-wide office's name (Setup › Desks and contacts); it can be renamed. */
  const ACC_OFFICE = useSetup((s) => s.office.name);
  const [title, setTitle] = useState(draft?.title ?? (tpl ? 'Move-in weekend: your arrival slot and what to bring' : ''));
  const [body, setBody] = useState(draft?.body ?? (tpl ? MOVE_IN_BODY : ''));
  const [sendTo, setSendTo] = useState<SendTo>(draft?.hall === 'All properties' ? 'All halls' : 'A hall, block or floor');
  const [hall, setHall] = useState(draft && draft.hall !== 'All properties' ? draft.hall : 'Ustinov College');
  const [whereIn, setWhereIn] = useState(draft && WHERE_IN.includes(draft.group) ? draft.group : 'Whole property');
  const [campus, setCampus] = useState('Durham City');
  const [starts, setStarts] = useState('Now');
  const [endsTouched, setEndsTouched] = useState(false);
  const [endsAt, setEndsAt] = useState<DateTime>({ date: utc(2026, 8, 26), time: '18:00' });
  const ends = draft?.ends && !endsTouched ? draft.ends : fmtDateTime(endsAt);
  const [postedAs, setPostedAs] = useState(draft?.postedAs ?? deskOf(draft && draft.hall !== 'All properties' ? draft.hall : 'Ustinov College'));
  const [view, setView] = useState<'Portal' | 'Email'>('Portal');
  const [tried, setTried] = useState(false);

  const group = sendTo === 'A hall, block or floor' && whereIn !== 'Whole property' ? whereIn : 'All residents';
  const audHall = sendTo === 'A hall, block or floor' ? hall : 'All properties';
  const count = sendTo === 'A campus' ? CAMPUSES[campus] : audienceCount(audHall, group);
  const audience = sendTo === 'A campus' ? `${campus} · all residents` : audienceOf(audHall, group);
  const tag = sendTo === 'All halls' ? 'All halls' : sendTo === 'A campus' ? campus : group !== 'All residents' ? group : hall.replace(' College', '');
  const poster = sendTo === 'All halls' ? ACC_OFFICE : postedAs;
  const errs = {
    title: !title.trim() ? 'Add a title' : undefined,
    body: !body.trim() ? 'Write the message' : undefined,
    ends: !ends.trim() ? 'Say when it stops showing' : undefined,
  };
  const e = (k: keyof typeof errs) => (tried ? errs[k] : undefined);
  const pickHall = (h: string) => { setHall(h); if (postedAs !== ACC_OFFICE) setPostedAs(deskOf(h)); };

  const build = (status: Notice['status'], extra: Partial<Notice> = {}): Notice => ({
    id: draft?.id ?? `nn${Date.now().toString(36)}`, title: title.trim(), audience, hall: audHall, group, count, status,
    channels: { email: true, portal: true, sms: false }, body, ends: ends.trim(), postedAs: poster, ...extra,
  });
  const store = (n: Notice) => (draft ? update('notices', n.id, n) : patch('notices', (ns) => [n, ...ns]));

  const saveDraft = () => once(() => {
    if (!title.trim()) { setTried(true); return; }
    store(build('Draft'));
    log(`saved a draft notice “${title.trim()}”`, 'Residents');
    toast.success('Draft saved');
    nav('/residents/notices?tab=Drafts');
  });
  const post = () => once(() => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    const now = starts === 'Now';
    const n = build(now ? 'Sent' : 'Scheduled', { when: now ? 'Today, 11:20' : starts, opened: now ? 0 : undefined });
    const undo = store(n);
    const closesTask = n.id === 'n1' && useDb.getState().tasks.some((t) => t.id === 't5' && !t.done);
    if (closesTask) patchDb('tasks', (ts) => ts.map((t) => (t.id === 't5' ? { ...t, done: true } : t)));
    log(`${now ? 'posted' : 'scheduled'} “${n.title}”`, 'Residents');
    const n2 = count.toLocaleString('en-GB');
    undoToast(now ? `Posted · emailing ${n2} residents` : `Scheduled for ${starts} · ${n2} residents${closesTask ? ' · task closed' : ''}`, () => { undo(); if (closesTask) patchDb('tasks', (ts) => ts.map((t) => (t.id === 't5' ? { ...t, done: false } : t))); });
    nav(now ? '/residents/notices?tab=Sent' : '/residents/notices?tab=Scheduled');
  });

  const close = () => nav('/residents/notices');
  const shown = preview(body).split('\u0001');
  const message = body ? shown.map((s, i) => (i % 2 ? <b key={i} className="font-semibold">{s}</b> : <Fragment key={i}>{s}</Fragment>)) : <span className="text-gray-400">Your message shows here.</span>;
  return (
    <UIDialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={(ev) => { ev.preventDefault(); (ev.currentTarget as HTMLElement | null)?.focus(); }} className="max-w-[1000px] h-[min(800px,calc(100vh-32px))] max-h-none">
        <div className="h-14 shrink-0 border-b border-[#E5E5E5] pl-6 pr-4 flex items-center gap-3">
          <DialogTitle className="flex-1 text-base leading-5 font-medium text-[#0A0A0A]">{draft ? 'Edit notice' : 'Post a notice'}</DialogTitle>
          <button type="button" aria-label="Close" onClick={close} className="size-7 shrink-0 rounded-lg border border-[#E5E5E5] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] text-[#0A0A0A] hover:bg-[#F5F5F5] flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring"><X size={16} /></button>
        </div>
        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 overflow-auto px-6 py-5 space-y-3">
            <SheetSection title="Send to" action={<Pill tone="blue">{count.toLocaleString('en-GB')} residents</Pill>}>
              <div className="space-y-4">
                <div role="radiogroup" aria-label="Send to" className="grid grid-cols-3 gap-2">
                  {([['A hall, block or floor', 'A property', Buildings, audienceCount(hall, 'All residents')], ['A campus', 'A campus', GraduationCap, CAMPUSES[campus]], ['All halls', 'All halls', Globe, audienceCount('All properties', 'All residents')]] as const).map(([o, label, I, n]) => {
                    const on = sendTo === o;
                    return (
                      <button key={o} type="button" role="radio" aria-checked={on} onClick={() => setSendTo(o)}
                        className={cx('relative text-left rounded-xl border bg-white p-3 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/25', on ? 'border-primary ring-1 ring-primary bg-[#F5F9FF]' : 'border-[#E5E5E5] hover:bg-gray-50')}>
                        <I size={18} weight={on ? 'fill' : 'regular'} className={on ? 'text-primary' : 'text-[#737373]'} />
                        <span className={cx('absolute top-3 right-3 size-4 rounded-full bg-white', on ? 'border-[5px] border-primary' : 'border border-gray-300')} />
                        <span className="block mt-3 text-sm font-medium text-[#0A0A0A]">{label}</span>
                        <span className="block text-xs text-[#737373]">Up to {n.toLocaleString('en-GB')}</span>
                      </button>
                    );
                  })}
                </div>
                {sendTo === 'A hall, block or floor' && (
                  <div className="grid grid-cols-2 gap-3 items-start">
                    <Field label="Property"><Select value={hall} onChange={(x) => pickHall(x.target.value)}>{HALLS.slice(1).map((h) => <option key={h} value={h}>{h}</option>)}</Select></Field>
                    <Field label="Block or floor"><Select value={whereIn} onChange={(x) => setWhereIn(x.target.value)}>{WHERE_IN.map((w) => <option key={w} value={w}>{w}</option>)}</Select></Field>
                  </div>
                )}
                {sendTo === 'A campus' && (
                  <Field label="Campus"><Select value={campus} onChange={(x) => setCampus(x.target.value)}>{Object.keys(CAMPUSES).map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
                )}
                <p className="text-xs text-[#737373]">Residents in residence only, each counted once.</p>
              </div>
            </SheetSection>
            <SheetSection title="Notice">
              <div className="space-y-4">
                <Field label="Title" hint={`${title.length} / 100`} error={e('title')}><Input maxLength={100} value={title} onChange={(x) => setTitle(x.target.value)} placeholder="e.g. Water off in Block C, Thursday 9–11" /></Field>
                <Field label="Message" hint={`${body.length.toLocaleString('en-GB')} / 2,000`} error={e('body')}><Textarea rows={5} maxLength={2000} value={body} onChange={(x) => setBody(x.target.value)} placeholder="Plain text. Links and line breaks are fine." /></Field>
              </div>
            </SheetSection>
            <SheetSection title="When it shows">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 items-start">
                  <Field label="Show from"><Select value={starts} onChange={(x) => setStarts(x.target.value)}>{STARTS.map((s0) => <option key={s0} value={s0}>{s0}</option>)}</Select></Field>
                  <Field label="Show until" error={e('ends')}><DateTimeField ariaLabel="Show until" value={endsAt} today={TODAY_PROTO} invalid={!!e('ends')} onChange={(v) => { setEndsAt(v); setEndsTouched(true); }} /></Field>
                </div>
                <Field label="Posted as">
                  <Select value={poster} disabled={sendTo === 'All halls'} onChange={(x) => setPostedAs(x.target.value)}>
                    {sendTo === 'All halls' ? <option value={ACC_OFFICE}>{ACC_OFFICE}</option> : [deskOf(hall), ACC_OFFICE].map((o) => <option key={o} value={o}>{o}</option>)}
                  </Select>
                </Field>
              </div>
            </SheetSection>
          </div>
          <aside className="w-[380px] shrink-0 border-l border-[#E5E5E5] bg-[#FAFAFA] overflow-auto p-6 flex flex-col gap-4">
            <div className="flex items-center"><span className="text-sm text-[#737373] whitespace-nowrap">As Amira Rahman</span>
              <div className="ml-auto"><Tabs value={view} onChange={setView} variant="segmented" tabs={[{ id: 'Portal', label: 'Portal' }, { id: 'Email', label: 'Email' }]} /></div></div>
            <ACard title="Preview"><div className="p-4">
              <div className="flex items-center gap-2 text-sm font-medium"><span className="size-5 rounded-md bg-[#4F46E5] text-white text-[11px] font-semibold flex items-center justify-center">D</span>Durham Residences
                {view === 'Portal' && <span className="ml-auto flex items-center gap-1.5"><Pill tone="grey">{tag}</Pill><Pill tone="blue">New</Pill></span>}</div>
              {view === 'Email' && <div className="mt-3 text-xs text-[#737373]">From {poster} · to {count.toLocaleString('en-GB')} residents</div>}
              <div className="text-sm font-semibold mt-3 break-words">{title || 'Untitled notice'}</div>
              <div className="text-sm text-gray-700 mt-2.5 whitespace-pre-wrap leading-relaxed break-words">{message}</div>
              {view === 'Portal' && <div className="text-xs text-[#737373] mt-3">{poster} · showing until {ends || '…'}</div>}
            </div></ACard>
            <p className="text-xs leading-4 text-[#737373]">Shows in the portal and goes by email, one per person.</p>
          </aside>
        </div>
        <FooterZone.Provider value><div className="h-16 shrink-0 border-t border-[#E5E5E5] px-6 flex items-center gap-2">
          <Button variant="ghost" onClick={saveDraft}>Save draft</Button>
          <div className="ml-auto flex items-center gap-2">
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" icon={null} onClick={post}>{starts === 'Now' ? 'Post notice' : 'Schedule notice'}</Button>
          </div>
        </div></FooterZone.Provider>
      </DialogContent>
    </UIDialog>
  );
}

/* ---------------- Report: 3017 (sent) and the scheduled view ---------------- */
const notOpened = [['Leo Grant', '1.2.B', 'Sat 10:00'], ['Hana Sato', '1.5.A', 'Sat 12:00'], ['Ravi Mehta', '2.1.A', 'Sat 14:00'], ['Chloé Martin', '2.3.B', 'Sun 10:00'], ['Tunde Bello', '3.4.A', 'Sun 12:00']];
/* Sent and scheduled notices open in a side sheet over the list (was a full page). */
function NoticeSheet({ n, onClose , nav: sheetNav }: { nav?: SheetNav;  n: Notice; onClose: () => void }) {
  const nav = useNavigate();
  const { update, patch } = useRms();
  const { log } = useDb();
  const once = useOnce();
  const [remind, setRemind] = useState(false);
  const short = n.title.split(':')[0];
  const opened = Math.round((n.count * (n.opened ?? 0)) / 100);
  const unopened = n.count - opened;
  const by = [n.channels.email && 'email', n.channels.portal && 'resident portal', n.channels.sms && 'SMS'].filter(Boolean).join(' and ');
  const dup = () => once(() => {
    const id = `nn${Date.now().toString(36)}`;
    patch('notices', (ns) => [{ ...n, id, title: `${n.title} (copy)`, status: 'Draft', opened: undefined, when: undefined, urgent: undefined }, ...ns]);
    toast.success('Duplicated as a draft');
    nav(`/residents/notices/${id}`);
  });
  const sendNow = () => once(() => {
    const undo = update('notices', n.id, { status: 'Sent', when: 'Today, 11:20', opened: n.id === 'n1' ? 70 : 0 });
    log(`sent “${n.title}”`, 'Residents');
    undoToast(`Sent to ${n.count.toLocaleString('en-GB')} residents`, undo);
  });
  const scheduled = n.status === 'Scheduled';
  const [tab, setTab] = useState<'overview' | 'unopened' | 'activity'>('overview');
  const h = [...n.id].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);
  const bounced = scheduled ? 0 : h % 4;
  const chans = [n.channels.email && 'Email', n.channels.portal && 'Portal', n.channels.sms && 'SMS'].filter(Boolean).join(' · ') || '—';
  const fmt = (x: number) => x.toLocaleString('en-GB');
  const time = (n.when ?? '').match(/\d{1,2}:\d{2}/)?.[0] ?? '09:00';
  const later = (mins: number) => { const [hh, mm] = time.split(':').map(Number); const t = hh * 60 + mm + mins; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  /* Figma "Side panel · Notice" 4073:17190: status pills top-right without icons; Overview, Not opened, Activity. */
  return (
    <>
      <Sheet open onClose={onClose} nav={sheetNav} width={520} title="Notice"
        footer={scheduled
          ? <Button variant="primary" icon={null} className="ml-auto" onClick={sendNow}>Send now</Button>
          : <><Button icon={null} className="ml-auto" onClick={dup}>Duplicate</Button><Button variant="primary" icon={null} disabled={!unopened} onClick={() => setRemind(true)}>{unopened ? `Remind ${fmt(unopened)}` : 'Everyone opened it'}</Button></>}>
        <SheetHero icon={Megaphone} name={n.title} meta={`${scheduled ? `Sends ${n.when}` : `Sent ${(n.when ?? '').toLowerCase().startsWith('today') ? (n.when ?? '').toLowerCase().replace(',', '') : n.when}`} · ${n.audience}`}
          facts={scheduled
            ? [['Audience', fmt(n.count)], ['Property', n.hall], ['Channels', chans]]
            : [['Delivered', fmt(n.count - bounced)], ['Opened', `${n.opened ?? 0}%`, (n.opened ?? 0) >= 60 ? 'green' : 'amber'], ['Bounced', String(bounced), bounced ? 'red' : undefined]]}>
          {n.status === 'Sent' ? <Pill tone="green">Sent</Pill> : n.status === 'Scheduled' ? <Pill tone="blue">Scheduled</Pill> : n.status === 'Ended' ? <Pill tone="purple">Ended</Pill> : <Pill tone="grey">Draft</Pill>}
          {n.urgent && <Pill tone="red">Urgent</Pill>}
        </SheetHero>
        <div className="-mx-5 mb-5">
          <LineTabs value={tab} onChange={setTab} tabs={scheduled ? [{ id: 'overview', label: 'Overview' }, { id: 'activity', label: 'Activity' }] : [{ id: 'overview', label: 'Overview' }, { id: 'unopened', label: 'Not opened' }, { id: 'activity', label: 'Activity' }]} />
        </div>
        {tab === 'overview' && <>
          {scheduled && (
            <div className="mb-3"><Note tone="grey" icon={Clock} title="New matches before it sends get it too" /></div>
          )}
          <SheetSection title="Message" action={scheduled ? <EditLink onClick={() => { update('notices', n.id, { status: 'Draft' }); toast('Unscheduled · back in Drafts'); nav(`/residents/notices/${n.id}`); }}>Edit</EditLink> : undefined}>
            <div className="text-sm text-[#0A0A0A] whitespace-pre-wrap leading-5">{preview(n.body).replace(/\u0001/g, '')}</div>
          </SheetSection>
          <SheetSection title="Details" rows={[
            ['Sent by', 'Arjun Mehta'],
            ...(n.urgent ? [['Urgent', 'Marked by Arjun Mehta'] as [string, string]] : []),
            ['Audience', `${n.audience} · ${fmt(n.count)} residents`],
            ['Channels', chans],
            ...(scheduled && n.pinned ? [['Pinned', `On the portal until ${n.pinned}`] as [string, string]] : []),
            ...(n.channels.sms ? [['Cost', `£${(n.count * 0.02).toFixed(2)} for SMS`] as [string, string]] : []),
          ]} />
        </>}
        {tab === 'unopened' && (unopened > 0 ? (
          <SheetSection title={`Not opened · ${fmt(unopened)}`}>
            {notOpened.map(([nm, rm], i) => {
              const bounce = bounced > 0 && i === notOpened.length - 1;
              return (
                <SheetRow key={nm} title={nm} sub={`${rm} · ${bounce ? `${by.split(' and ')[0]} bounced` : `${by} delivered`}`}
                  end={bounce ? <Pill tone="red">Bounced</Pill> : <Button size="sm" icon={null} onClick={() => toast.success(`Reminder sent to ${nm.split(' ')[0]}`)}>Remind</Button>} />
              );
            })}
            {unopened > notOpened.length && <SheetRow title={<span className="text-[#737373]">and {fmt(unopened - notOpened.length)} more</span>} />}
          </SheetSection>
        ) : <Empty art="records" title="Everyone has opened it" sub="Nobody left to remind." />)}
        {tab === 'activity' && (
          <SheetSection title="Activity">
            {!scheduled && opened > 0 && <SheetRow lead={<Avatar name="System" size={24} />} title={`${fmt(opened)} residents opened it`} sub={later(150)} />}
            {!scheduled && <SheetRow lead={<Avatar name="System" size={24} />} title={`Delivered to ${fmt(n.count - bounced)}${bounced ? ` · ${bounced} bounced` : ''}`} sub={later(1)} />}
            <SheetRow lead={<Avatar name="Arjun Mehta" size={24} />} title={scheduled ? `Arjun Mehta scheduled the notice for ${n.when}` : 'Arjun Mehta sent the notice'} sub={scheduled ? 'Earlier' : time} />
          </SheetSection>
        )}
      </Sheet>
      <Modal open={remind} onClose={() => setRemind(false)} title="Send a reminder" sub={`To the ${unopened.toLocaleString('en-GB')} residents who haven’t opened it yet.`}
        footer={<><Button onClick={() => setRemind(false)}>Cancel</Button><Button variant="primary" icon={PaperPlaneTilt} onClick={() => once(() => { setRemind(false); log(`sent a reminder for “${n.title}”`, 'Residents'); toast.success(`Reminder sent to ${unopened.toLocaleString('en-GB')} residents by SMS`); })}>Send reminder</Button></>}>
        <Field label="SMS"><Textarea rows={3} defaultValue={`Durham Residences: ${short}. Read it in your email or the resident portal.`} /></Field>
        <DL rows={[['Cost', `About £${(unopened * 0.04).toFixed(2)} · 4p a message`]]} />
      </Modal>
    </>
  );
}
