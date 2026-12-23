import { cloneElement, isValidElement, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowUp, Bell, Check, CheckCircle, CircleDashed, Drop, Envelope, FileText, Fan, HardHat, ImageSquare, Key, Lamp, LightbulbFilament, LightningSlash, Lock,
  Minus, PaperPlaneTilt, PawPrint, Plus, RadioButton, ArrowCounterClockwise, Shower, Siren, Snowflake, SpinnerGap, Thermometer, Timer, Toilet, User, UserMinus, UserPlus, WarningCircle, WashingMachine, WifiSlash, Wind, Wrench, Door, Fire, type Icon,
} from '../../components/icons';
import { toast } from 'sonner';
import { useDb } from '../../data/store';
import { fmtSla, hallShort, useRms, type Fault, type FaultIcon, type FaultStatus, type Priority } from '../../data/residents';
import { PRIORITY_OF, faultCategory, useSetup, type Category } from '../../data/setup';
import { Check as CheckBox, PersonName, Avatar, Button, Card, Empty, Field, FilterButton, inFilter, type Filters, Input, Note, Pill, SearchInput, Select, Sheet, SheetHero, SheetRow, SheetSection, Table, Textarea, Toolbar, listNav, type SheetNav } from '../../components/ui';
import { Tabs as UITabs, TabsList, TabsTrigger } from '../../components/shadcn/tabs';
import { MaintenanceBoard } from './MaintenanceBoard';
import { LineTabs, PanelModal, Seg } from '../inventory/common';
import { KV, Modal, Panel, RadioInline, ResidentCombo, Person, Photo, RHeader, RadioRow, Timeline, ToggleRow, undoToast, useOnce } from './kit';

const faultIcon: Record<FaultIcon, Icon> = {
  leak: Drop, power: LightningSlash, lock: Lock, shower: Shower, lamp: Lamp, wifi: WifiSlash, cold: Thermometer, window: Wind, fan: Fan, toilet: Toilet,
  light: LightbulbFilament, laundry: WashingMachine, mould: Drop, wardrobe: Door, fridge: Snowflake, blind: Wind, alarm: Bell, hot: Fire,
};
export const PriorityPill = ({ p }: { p: Priority }) => (p === 'Urgent' ? <Pill tone="red" icon={Siren}>Urgent</Pill> : p === 'High' ? <Pill tone="orange" icon={ArrowUp}>High</Pill> : <Pill tone="grey" icon={Minus}>Normal</Pill>);
/* Repairs table (RMS PRD R5.3, Figma 4383:20149): the seed keeps its old fields; these map them to the PRD's words. */
const repairRef = (x: Fault) => `RP-${(x.ref.match(/\d+/)?.[0] ?? '0').padStart(6, '0')}`;
const refNo = (x: Fault) => Number(x.ref.match(/\d+/)?.[0] ?? 0);
const PRIORITY_PRD: Record<Priority, [string, 'red' | 'orange' | 'grey', number]> = { Urgent: ['Emergency', 'red', 0], High: ['Urgent', 'orange', 1], Normal: ['Routine', 'grey', 2] };
/* PRD repair categories (R9.2) live in the Setup store; the seed's older labels map onto them (faultCategory). */
const categoryOf = (x: Fault, cats: Category[]) => { const c = faultCategory(x.category); return cats.some((k) => k.name === c) ? c : 'Something else'; };
/* Outside firms in the seed's assignee names: for those the repair has an outside contractor and no staff assignee. */
const FIRMS = ['Northern Heating', 'Estates helpdesk', 'IT team'];
const contractorOf = (x: Fault) => x.contractor ?? (x.assignee && FIRMS.includes(x.assignee) ? x.assignee : undefined);
const visitOf = (x: Fault) => x.visit ?? (x.status === 'New' && !x.assignee ? undefined : ['Tue 12 Oct, morning', 'Wed 13 Oct, 14:00', 'Thu 14 Oct, afternoon'][refNo(x) % 3]);

function StageCell({ x }: { x: Fault }) {
  if (x.status === 'On hold') return <Pill tone="purple">On hold</Pill>;
  if (x.status === 'Fixed') return <Pill tone="green">Resolved</Pill>;
  if (x.status === 'In progress') return <Pill tone="amber">In progress</Pill>;
  return x.assignee ? <Pill tone="blue">Assigned</Pill> : <Pill tone="blue">New</Pill>;
}
/** How long ago it was reported (dummy, from the reference: newer references are more recent). */
const reportedAgo = (x: Fault) => { const h = Math.max(1, (211 - refNo(x)) * 3); return h < 24 ? `${h} h` : `${Math.round(h / 24)} d`; };

/* ---------------- List: 3022, 3121 (empty), 3214 ---------------- */
const STATUSES: FaultStatus[] = ['New', 'In progress', 'On hold', 'Fixed'];
const pastSla = (x: Fault) => x.slaMins < 0 && x.status !== 'On hold' && x.status !== 'Fixed';

export function MaintenanceList() {
  const [sp, setSp] = useSearchParams();
  const open = sp.get('open');
  /* ?job=<id> opens the job in a side sheet over the board or table. */
  const job = sp.get('job');
  const setJob = (id: string | null) => setSp((p) => { const n = new URLSearchParams(p); if (id) n.set('job', id); else n.delete('job'); return n; }, { replace: true });
  /* The SLA-sorted table is the default view; ?view=board shows the board (Figma 2059:281). */
  const view = sp.get('view') === 'board' ? 'board' : 'table';
  const setView = (v: string) => setSp((p) => { const n = new URLSearchParams(p); if (v === 'board') n.set('view', 'board'); else n.delete('view'); return n; }, { replace: true });
  const [q, setQ] = useState('');
  const faults = useRms((s) => s.faults);
  const [f, setF] = useState<Filters>({ status: ['New', 'In progress', 'On hold'] });
  const [logging, setLogging] = useState(() => sp.get('log') === '1');
  const [contractors, setContractors] = useState(false);
  const hallOf = (x: Fault) => x.where.split(' · ')[0];
  const needle = q.trim().toLowerCase();
  const scoped = faults.filter((x) => inFilter(f.hall, hallOf(x)) && inFilter(f.priority, x.priority)
    && inFilter(f.assignee, x.assignee ?? 'Not assigned')
    && inFilter(f.sla, pastSla(x) ? 'Overdue' : 'On time')
    && (!needle || [x.ref, x.title, x.where, x.reporter ?? ''].some((v) => v.toLowerCase().includes(needle))));
  const rows = useMemo(() => {
    const r = scoped.filter((x) => inFilter(f.status, x.status));
    /* Emergency, Urgent, Routine, then oldest first (PRD R5.3). */
    return [...r].sort((a, b) => PRIORITY_PRD[a.priority][2] - PRIORITY_PRD[b.priority][2] || refNo(a) - refNo(b));
  }, [scoped, f.status]);
  /* Links from Home and elsewhere (?open=<id>) open the job in the side sheet over the board. */
  if (open) return <Navigate to={`/residents/maintenance?job=${open}`} replace />;
  return (
    <>
      <RHeader icon={Wrench} crumbs={[['Residents']]} title="Repairs">
        {/* V3 (Figma 3918:47856): the Table/Board switch is a page-level choice, so it sits in the header, with its labels. */}
        <Button icon={HardHat} onClick={() => setContractors(true)}>Contractors</Button>
        <Button variant="primary" icon={Plus} onClick={() => setLogging(true)}>Log a repair</Button>
      </RHeader>
      {/* Toolbar: search on the left; the filters and the Table/Board switch together on the right. */}
      {faults.length > 0 && (
        <Toolbar right={<>
          <FilterButton value={f} onChange={setF} defs={[
            ...(view === 'table' ? [{ id: 'status', label: 'Status', options: STATUSES, tones: { New: 'blue', 'In progress': 'amber', 'On hold': 'purple', Fixed: 'green' } as const }] : []),
            { id: 'priority', label: 'Priority', options: ['Urgent', 'High', 'Normal'], tones: { Urgent: 'red', High: 'orange', Normal: 'grey' } },
            { id: 'sla', label: 'Deadline', options: ['Overdue', 'On time'], tones: { Overdue: 'red', 'On time': 'green' } },
            { id: 'hall', label: 'Property', options: ['Ustinov', 'Collingwood', 'Van Mildert', 'St Mary’s', 'Josephine Butler'] },
            { id: 'assignee', label: 'Assignee', options: ['Not assigned', ...[...new Set(faults.map((x) => x.assignee).filter((a): a is string => !!a))].sort()] },
          ]} />
          <UITabs value={view} onValueChange={setView}>
            <TabsList aria-label="View">
              <TabsTrigger value="table">Table</TabsTrigger>
              <TabsTrigger value="board">Board</TabsTrigger>
            </TabsList>
          </UITabs>
        </>}>
          <div className="w-[260px] min-w-[140px] shrink [&>label]:!w-full"><SearchInput value={q} onChange={setQ} placeholder="Job, resident or room" /></div>
        </Toolbar>
      )}
      {view === 'board' ? <MaintenanceBoard faults={scoped} onLog={() => setLogging(true)} selected={job} onOpen={setJob} /> : (
      <Table rows={rows} onRow={(x) => setJob(x.id)} selected={job ?? undefined} footer={false} columns={false}
        empty={<Empty art="faults" icon={Wrench} title={faults.length ? 'No faults match' : 'No faults yet'} sub={faults.length ? 'Try another search or clear the filters.' : 'Faults residents report show here.'} action={<Button icon={Plus} onClick={() => setLogging(true)}>Log a repair</Button>} />}
        cols={[
          { key: 'r', label: 'Ref', className: 'w-[120px]', render: (x) => <span className="font-mono text-[#737373] whitespace-nowrap">{repairRef(x)}</span> },
          { key: 't', label: 'Repair', render: (x) => <span className="block font-medium truncate whitespace-nowrap">{x.title}</span> },
          { key: 'w', label: 'Where', render: (x) => <span className="block text-gray-500 truncate whitespace-nowrap">{x.where.replace(/ · /g, ' › ')}</span> },
          { key: 'p', label: 'Priority', className: 'w-[112px]', render: (x) => { const [l, t] = PRIORITY_PRD[x.priority]; return <Pill tone={t}>{l}</Pill>; } },
          { key: 's', label: 'Stage', className: 'w-[128px]', render: (x) => <StageCell x={x} /> },
          { key: 'a', label: 'Assigned', className: 'w-[168px]', render: (x) => (x.assignee ? <span className="flex items-center gap-2 min-w-0 whitespace-nowrap"><Avatar name={x.assignee} size={20} /><span className="truncate">{x.assignee}</span></span> : <span className="text-[#737373]">Unassigned</span>) },
          { key: 'd', label: 'Reported', className: 'w-[96px]', render: (x) => <span className="text-gray-500 whitespace-nowrap">{reportedAgo(x)}</span> },
        ]} />
      )}
      <LogFault open={logging} onClose={() => setLogging(false)} />
      <ContractorsSheet open={contractors} onClose={() => setContractors(false)} />
      <FaultPeek id={job} nav={listNav(rows, (x) => x.id === job, (x) => setJob(x.id))} onClose={() => setJob(null)} />
    </>
  );
}

/* Log a repair (RMS PRD R5.2, Figma 4383:21014): for a resident or for a shared area, how it was reported, category
   with its default priority, what's wrong, and entry permission when it's in a resident's room. */
const HOW_REPORTED = ['Phone', 'Walk-in', 'Email', 'Staff found it'] as const;
const HALLS = ['Ustinov', 'Collingwood', 'Van Mildert', 'St Mary’s', 'Josephine Butler'];
function LogFault({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { patch } = useRms();
  const residents = useRms((s) => s.residents);
  /* Only switched-on categories can be picked for a new repair (R9.2). */
  const categories = useSetup((s) => s.categories).filter((c) => c.on);
  const once = useOnce();
  const [forWho, setForWho] = useState<'A resident' | 'A shared area'>('A resident');
  const [who, setWho] = useState('');
  const [hall, setHall] = useState('');
  const [spot, setSpot] = useState('');
  const [how, setHow] = useState<(typeof HOW_REPORTED)[number]>('Phone');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState<Priority>('Normal');
  const [desc, setDesc] = useState('');
  const [entry, setEntry] = useState(true);
  const [tried, setTried] = useState(false);
  const r = residents.find((x) => x.id === who);
  const text = desc.trim();
  const errs = {
    who: forWho === 'A resident' && !r ? 'Choose the resident' : undefined,
    hall: forWho === 'A shared area' && !hall ? 'Choose the property' : undefined,
    category: !category ? 'Choose a category' : undefined,
    desc: text.length < 10 ? 'Say what’s wrong in at least 10 characters' : undefined,
  };
  const reset = () => { setForWho('A resident'); setWho(''); setHall(''); setSpot(''); setHow('Phone'); setCategory(''); setPriority('Normal'); setDesc(''); setEntry(true); setTried(false); };
  const close = () => { reset(); onClose(); };
  const pickCategory = (c: string) => { setCategory(c); setPriority(PRIORITY_OF(c)); };
  const submit = () => once(() => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    const place = r ? `${hallShort(r.hall)} · ${r.room}` : [hall, spot.trim()].filter(Boolean).join(' · ');
    const n = 211 + useRms.getState().faults.filter((x) => x.id.startsWith('mn')).length;
    const id = `mn${n}`;
    const title = text.split(/[.\n]/)[0].slice(0, 60);
    const fault: Fault = { id, ref: `MT-${n}`, title, icon: 'leak', where: place, priority, category, slaMins: 7200, status: 'New',
      reporter: r?.name ?? 'Arjun Mehta', reporterRoom: r?.room ?? 'Staff', reported: 'Just now', report: `${text}${r ? ` · ${entry ? 'Staff can go in if no one is there' : 'Only when the resident is in'}` : ''} · reported by ${how.toLowerCase()}`, stage: 1 };
    patch('faults', (fs) => [fault, ...fs]);
    toast.success(`${repairRef(fault)} logged`, { description: r ? `${r.name.split(' ')[0]} gets an email with the reference.` : `${PRIORITY_PRD[priority][0]} · ${category}` });
    close();
  });
  const e = (k: keyof typeof errs) => (tried ? errs[k] : undefined);
  return (
    <PanelModal open={open} onClose={close} eyebrow="Log a repair" width={600}
      right={<><Button onClick={close}>Cancel</Button><Button variant="primary" icon={null} onClick={submit}>Log repair</Button></>}>
      <SheetSection title="Who it’s for">
        <div className="space-y-4">
          <Seg className="w-full" value={forWho} onChange={setForWho} options={['A resident', 'A shared area']} />
          {forWho === 'A resident' ? (
            <Field label="Resident" error={e('who')}>
              <ResidentCombo value={who} onChange={setWho} residents={residents} invalid={!!e('who')} />
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3 items-start">
              <Field label="Property" error={e('hall')}><Select value={hall} onChange={(x) => setHall(x.target.value)}><option value="">Choose a property</option>{HALLS.map((h) => <option key={h} value={h}>{h}</option>)}</Select></Field>
              <Field label="Block, floor or room (optional)"><Input value={spot} onChange={(x) => setSpot(x.target.value)} placeholder="e.g. Block C kitchen" /></Field>
            </div>
          )}
          <Field label="How it was reported"><RadioInline label="How it was reported" value={how} onChange={setHow} options={HOW_REPORTED} /></Field>
        </div>
      </SheetSection>
      <SheetSection title="The repair">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 items-start">
            <Field label="Category" error={e('category')}><Select value={category} onChange={(x) => pickCategory(x.target.value)}><option value="">Choose a category</option>{categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}</Select></Field>
            <Field label="Priority" hint={category ? (priority === PRIORITY_OF(category) ? 'The category’s default' : 'Changed from the default') : undefined}>
              <Select value={priority} onChange={(x) => setPriority(x.target.value as Priority)}>{(['Urgent', 'High', 'Normal'] as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY_PRD[p][0]}</option>)}</Select>
            </Field>
          </div>
          <Field label="What’s wrong" hint={`${text.length} / 1,000`} error={e('desc')}>
            <Textarea rows={4} maxLength={1000} value={desc} onChange={(x) => setDesc(x.target.value)} placeholder="e.g. The shower drains slowly and the tray fills up within a minute." />
          </Field>
        </div>
      </SheetSection>
      {r && (
        <SheetSection title="Access">
          <CheckBox checked={entry} onChange={setEntry} label="Staff can go into the room if no one is there" />
        </SheetSection>
      )}
    </PanelModal>
  );
}

function ContractorsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Contractors">
      <SheetSection title="In-house and contract · 5">
      {[['Dave Hughes', 'In-house plumber · 2 jobs today', 'In-house'], ['Kim Lowe', 'In-house electrician · off today', 'In-house'], ['Northern Heating Ltd', 'Heating and plumbing · £85 call-out · £120 out of hours', 'Contract'], ['Estates helpdesk', 'Operator estates team · 3–5 days', 'Operator'], ['IT team', 'Wi-Fi and network', 'Operator']].map(([n, s, t]) => (
        <SheetRow key={n} lead={<Avatar name={n} size={24} />} title={n} sub={s} end={<Pill tone="grey">{t}</Pill>} />
      ))}
      </SheetSection>
    </Sheet>
  );
}

/* ---------------- Detail: 3023–3026, 3215, 3216 ---------------- */
const radiatorSteps = (f: Fault) => {
  const s = f.stage ?? 1;
  return [
    { title: 'Reported by Leo Grant', sub: 'Resident portal · 3 photos', when: 'Mon 08:12' },
    { title: `Assigned to ${f.assignee ?? 'Dave Hughes'} by Arjun Mehta`, sub: 'Visit today 14:00–16:00 · Leo told by email', when: 'Mon 09:05' },
    { title: 'Dave on site', sub: 'Leak stopped · valve needs replacing', when: 'Mon 14:10' },
    { title: 'Part ordered: TRV valve 15mm', sub: 'From stores · arrives Tuesday morning', when: 'Mon 14:40' },
    s > 4 ? { title: 'Valve replaced · tested for an hour', sub: '£42 parts · 1h labour', when: 'Tue 10:30' } : { title: 'Fit the new valve', sub: 'Booked Tue 09:00', when: 'Tue' },
    s > 5 ? { title: 'Leo confirmed it’s fixed', sub: '“All dry now, thanks!” · in the portal', when: 'Tue 11:20' } : { title: 'Leo confirms it’s fixed', sub: 'Asked automatically when Dave marks it done' },
  ].map((x, i) => ({ ...x, done: i < s }));
};
const genericSteps = (f: Fault) => {
  const s = f.stage ?? (f.status === 'Fixed' ? 5 : f.status === 'In progress' ? 3 : f.assignee ? 2 : 1);
  const who = f.reporter ?? 'a resident';
  return [
    { title: `Reported by ${who}`, sub: 'Resident portal', when: f.reported ?? 'Earlier' },
    { title: f.assignee ? `Assigned to ${f.assignee}` : 'Assign someone', sub: f.approvedNote ? 'Out-of-hours call-out approved by Aisha Khan' : f.assignee ? 'Visit booked · resident told by email' : 'Nobody on it yet', when: f.assignee ? 'Today' : undefined },
    { title: f.status === 'On hold' ? 'On hold' : 'On site', sub: f.status === 'On hold' ? 'Ordered · arrives this week' : 'Logged by the engineer' },
    { title: 'Fixed', sub: 'Marked done by the engineer' },
    { title: 'Resident confirms it’s fixed', sub: 'Asked automatically when it is marked done' },
  ].map((x, i) => ({ ...x, done: i < s }));
};

export function FaultDetail() {
  const { id } = useParams();
  const f = useRms((s) => s.faults.find((x) => x.id === id));
  if (!f) return <Navigate to="/residents/maintenance" replace />;
  return <FaultPage key={f.id} f={f} />;
}

/** The state, actions and dialogs the job page and the board's side panel share. */
function useFaultView(f: Fault) {
  const { update } = useRms();
  const { patch: patchDb, log } = useDb();
  const [assigning, setAssigning] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const once = useOnce();
  const isRad = f.id === 'm1';
  const first = (f.reporter ?? 'resident').split(' ')[0];
  const late = f.slaMins < 0 && f.status === 'New';
  const steps = isRad ? radiatorSteps(f) : genericSteps(f);

  const markFixed = () => once(() => {
    const undo = update('faults', f.id, { status: 'Fixed', stage: 6, fixedIn: isRad ? '19h 08m' : '1d 2h' });
    log(`marked ${f.ref} fixed · ${f.title}`, 'Residents');
    undoToast(isRad ? `${f.ref} fixed on time · Leo confirmed · £42 charged to Ustinov repairs` : `${f.ref} fixed · ${f.reporter ? `${first} asked to confirm` : 'logged against the property'}`, undo);
  });
  const logUpdate = () => {
    const s = f.stage ?? 2;
    if (s >= 5) return;
    update('faults', f.id, { stage: s + 1 });
    toast.success(steps[s].title, { description: steps[s].sub });
  };
  const primary = !f.assignee
    ? <Button variant="primary" icon={UserPlus} onClick={() => setAssigning(true)}>Assign</Button>
    : f.status === 'Fixed'
      ? <Button icon={ArrowCounterClockwise} onClick={() => { update('faults', f.id, { status: 'In progress', stage: isRad ? 4 : 2 }); toast(`${f.ref} reopened`, { description: 'The deadline clock carries on from where it stopped.' }); }}>Reopen</Button>
      : <Button variant="primary" icon={Check} onClick={markFixed}>Mark fixed</Button>;
  /* Only a resident gets a message; staff reports (the porter at reception) don't. */
  const message = f.reporter && f.reporterRoom !== 'Staff' && !f.reporterRoom?.includes('reception') ?<Button icon={Envelope} onClick={() => setMessaging(true)}>Message {first}</Button> : null;

  const statusPill = f.status === 'Fixed' ? <Pill tone="green" icon={CheckCircle}>Fixed</Pill>
    : late && !f.assignee ? <Pill tone="red" icon={Timer}>Overdue</Pill>
      : !f.assignee ? <Pill tone="amber" icon={User}>Not assigned</Pill>
        : f.status === 'On hold' ? <Pill tone="purple">On hold</Pill>
          : <Pill tone="blue" icon={SpinnerGap}>In progress</Pill>;
  const pills = <><PriorityPill p={f.priority} />{statusPill}<Pill tone="orange" outline>{f.category}</Pill></>;
  const sub = f.status === 'Fixed' && isRad
    ? 'Ustinov College · Block C · 3.14.C · reported by Leo Grant in the resident portal on Mon 21 Sep, 08:12 · fixed in 19h, within the 24h deadline'
    : f.sub ?? `${f.where} · reported by ${f.reporter ?? 'a resident'} in the resident portal · ${f.status === 'Fixed' ? `fixed in ${f.fixedIn}` : f.status === 'On hold' ? 'waiting on parts' : `due in ${fmtSla(f.slaMins)}`}`;

  const overlays = (
    <>
      <AssignSheet f={f} open={assigning} onClose={() => setAssigning(false)} onDone={(name, closeTask) => {
        if (closeTask) patchDb('tasks', (ts) => ts.map((t) => (t.id === 't1' ? { ...t, done: true } : t)));
        log(`assigned ${f.ref} to ${name}`, 'Residents');
      }} />
      <Modal open={messaging} onClose={() => setMessaging(false)} title={`Message ${f.reporter}`} sub="By email and in the resident portal."
        footer={<><Button onClick={() => setMessaging(false)}>Cancel</Button><Button variant="primary" icon={PaperPlaneTilt} onClick={() => { setMessaging(false); toast.success(`Message sent to ${first}`); }}>Send</Button></>}>
        <Textarea rows={4} defaultValue={`Hi ${first}, thanks for reporting this. ${f.assignee ? `${f.assignee.split(' ')[0]} is on it and` : 'We’re finding someone now and'} we’ll let you know the visit time.`} />
      </Modal>
    </>
  );
  return { isRad, late, steps, logUpdate, primary, message, pills, sub, overlays };
}
type FaultView = ReturnType<typeof useFaultView>;

/** The report, progress and details, in the job page's two columns. The side panel has its own tabs (FaultPanelBody). */
function FaultSections({ f, v }: { f: Fault; v: FaultView }) {
  const { isRad, late, steps, logUpdate } = v;
  const main = (
    <div className="space-y-4">
      {f.approvedNote && <Note tone="green" icon={CheckCircle} title={f.approvedNote}>Out-of-hours call-out · charged to Ustinov repairs.</Note>}
      <Card className="p-4">
        <div className="flex items-center gap-2.5">
          <Person name={f.reporter ?? 'Resident'} />
          <div className="flex-1"><div className="text-sm leading-5 font-semibold">{f.reporter ?? 'A resident'}</div><div className="text-xs text-gray-500">{f.reporterRoom ? (f.reporterRoom.includes('reception') ? f.reporterRoom : `Resident · ${f.reporterRoom}`) : `Resident · ${f.where.split(' · ')[1] ?? ''}`}</div></div>
          <span className="text-xs text-gray-500">{f.reported ?? 'Earlier'}</span>
        </div>
        <p className="text-sm leading-5 text-[#404040] mt-3">{f.report ?? `${f.title}. Please could someone take a look?`}</p>
        {isRad && <div className="flex gap-2 mt-3"><Photo /><Photo /><Photo /></div>}
        {isRad && <div className="flex gap-4 mt-3 text-xs text-gray-500"><span className="flex items-center gap-1.5"><Key size={13} className="text-gray-400" />OK to enter when I’m out</span><span className="flex items-center gap-1.5"><PawPrint size={13} className="text-gray-400" />No pets</span></div>}
      </Card>
      {f.assignee && (
        <Panel title="Progress" right={f.status === 'Fixed' ? (isRad ? 'fixed in 19h 08m' : `fixed in ${f.fixedIn}`) : f.status === 'On hold' ? 'Deadline paused' : `${isRad ? '15h' : fmtSla(Math.max(f.slaMins, 0))} left`}>
          <Timeline steps={steps} />
          {f.status !== 'Fixed' && isRad && (f.stage ?? 2) < 5 && <Button size="sm" className="mt-4" icon={Plus} onClick={logUpdate}>Log an update</Button>}
        </Panel>
      )}
    </div>
  );
  const side = (
    <div className="space-y-4">
      {isRad && !f.assignee && <Note tone="amber" icon={WarningCircle} title="Water near a socket">Marked urgent: 24-hour deadline.</Note>}
      {late && !f.assignee && <Note tone="red" icon={Timer} title={`Overdue by ${fmtSla(f.slaMins)}`}>Whole-block urgent faults have a 4-hour deadline.</Note>}
      <Panel title="Details">
        <KV rows={[
          ['Category', isRad ? 'Heating · radiator' : f.category],
          ['Room', isRad ? '3.14.C · Standard single' : f.rooms ? `Block C · ${f.rooms} rooms` : f.where.split(' · ')[1] ?? f.where],
          ...(isRad ? [['Asset', <span><span className="font-mono text-xs">RAD-C214-01</span> · fitted 2019</span>], ['Last job here', 'MT-088 · bled radiator · Jan 2026']] as [string, ReactNode][] : []),
          ['Assigned', f.assignee ? <PersonName name={f.assignee}>{f.assignee === 'Dave Hughes' && <span className="text-[#737373] whitespace-nowrap">· in-house plumber</span>}</PersonName> : <span className="text-[#737373]">Nobody yet</span>],
        ]} />
      </Panel>
    </div>
  );
  return <>{main}{side}</>;
}

function FaultPage({ f }: { f: Fault }) {
  const v = useFaultView(f);
  return (
    <>
      <RHeader icon={Wrench} crumbs={[['Residents', '/residents'], ['Repairs', '/residents/maintenance']]} title={f.ref}>
        {v.message}{v.primary}
      </RHeader>
      <div className="flex-1 overflow-auto">
        <div className="px-6 pt-6 pb-5 border-b border-[#F5F5F5]">
          <div className="flex items-center gap-2 flex-wrap"><h2 className="text-[20px] font-medium tracking-tight mr-1">{f.title}</h2>{v.pills}</div>
          <p className="text-sm text-gray-500 mt-1">{v.sub}</p>
        </div>
        <div className="p-6 grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5 items-start max-w-[1200px]">
          <FaultSections f={f} v={v} />
        </div>
      </div>
      {v.overlays}
    </>
  );
}

/** A job opened from the board or the table: the job page's content in a side sheet, so the board stays put. */
export function FaultPeek({ id, onClose , nav }: { nav?: SheetNav;  id: string | null; onClose: () => void }) {
  const f = useRms((s) => s.faults.find((x) => x.id === id));
  /* Keep the last job on screen while the sheet animates out. */
  const last = useRef<Fault | undefined>(undefined);
  if (f) last.current = f;
  const shown = f ?? last.current;
  return shown ? <PeekSheet key={shown.id} f={shown} open={!!f} nav={nav} onClose={onClose} /> : null;
}
function PeekSheet({ f, open, onClose , nav }: { nav?: SheetNav;  f: Fault; open: boolean; onClose: () => void }) {
  const v = useFaultView(f);
  const [tab, setTab] = useState<'overview' | 'updates' | 'photos'>('overview');
  /* Footer per Figma: plain buttons, no icons. */
  const plain = (b: ReactNode) => (isValidElement<{ icon?: unknown }>(b) ? cloneElement(b, { icon: null }) : b);
  const statusPill = f.status === 'Fixed' ? <Pill tone="green">Fixed</Pill>
    : v.late && !f.assignee ? <Pill tone="red">Overdue</Pill>
      : !f.assignee ? <Pill tone="amber">Not assigned</Pill>
        : f.status === 'On hold' ? <Pill tone="purple">On hold</Pill>
          : <Pill tone="blue">In progress</Pill>;
  return (
    <>
      <Sheet open={open} onClose={onClose} nav={nav} width={520} title={`Fault · ${f.ref}`}
        footer={<>{plain(v.message)}{plain(v.primary)}</>}>
        <SheetHero icon={faultIcon[f.icon]} name={f.title}
          meta={`${f.where}${f.reporter ? ` · Reported by ${f.reporter}` : ''}`}
          facts={[
            ['SLA', f.status === 'Fixed' ? `Fixed in ${f.fixedIn ?? '—'}` : f.status === 'On hold' ? 'Paused' : f.slaMins < 0 ? `Overdue ${fmtSla(Math.abs(f.slaMins))}` : `${fmtSla(f.slaMins)} left`, f.status !== 'Fixed' && f.status !== 'On hold' && f.slaMins < 0 ? 'red' : undefined],
            ['Assigned', f.assignee ?? 'Nobody', f.assignee ? undefined : 'amber'],
            ['Logged', f.reported ?? '—'],
          ]}>
          {f.priority !== 'Normal' && <Pill tone={f.priority === 'Urgent' ? 'red' : 'orange'}>{f.priority}</Pill>}
          {statusPill}
        </SheetHero>
        <div className="-mx-5 mb-5">
          <LineTabs value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'updates', label: 'Updates' }, { id: 'photos', label: 'Photos' }]} />
        </div>
        <FaultPanelBody f={f} v={v} tab={tab} />
      </Sheet>
      {v.overlays}
    </>
  );
}

/* Prototype photo count for a job without the radiator's three: stable by id, 0–2. */
const photoCount = (f: Fault) => (f.id === 'm1' ? 3 : [...f.id].reduce((h, c) => h + c.charCodeAt(0), 0) % 3);
const STEP_ICON = {
  done: <CheckCircle size={20} weight="fill" className="shrink-0 text-[#0B8A4C]" />,
  now: <RadioButton size={20} className="shrink-0 text-primary" />,
  todo: <CircleDashed size={20} className="shrink-0 text-[#A3A3A3]" />,
};

/** The Fault panel's tabs (Figma 4067:18295, 4074:19110, 4074:19281). */
function FaultPanelBody({ f, v, tab }: { f: Fault; v: FaultView; tab: 'overview' | 'updates' | 'photos' }) {
  const { isRad, late, steps, logUpdate } = v;
  const notes = [
    f.approvedNote && <Note key="ok" tone="green" icon={CheckCircle} title={f.approvedNote}>Out-of-hours call-out · charged to Ustinov repairs.</Note>,
    isRad && !f.assignee && <Note key="rad" tone="amber" icon={WarningCircle} title="Water near a socket">Marked urgent: 24-hour deadline.</Note>,
    late && !f.assignee && <Note key="late" tone="red" icon={Timer} title={`Overdue by ${fmtSla(f.slaMins)}`}>Whole-block urgent faults have a 4-hour deadline.</Note>,
  ].filter(Boolean);
  const reporter = f.reporter ?? 'A resident';
  if (tab === 'updates') {
    /* Newest first: the steps that have happened, as people's updates. */
    const done = steps.filter((s) => s.done).reverse();
    const who = (t: string) => (t.startsWith('Reported') ? reporter : t.startsWith('Assigned') ? 'Arjun Mehta' : f.assignee ?? 'Arjun Mehta');
    return (
      <SheetSection title={`Updates · ${done.length}`}>
        {done.map((s) => <SheetRow key={s.title} lead={<Person name={who(s.title)} size={24} />} title={s.title} sub={[s.sub, s.when].filter(Boolean).join(' · ')} />)}
        {f.status !== 'Fixed' && isRad && (f.stage ?? 2) < 5 && <Button size="sm" className="mt-3" icon={Plus} onClick={logUpdate}>Log an update</Button>}
      </SheetSection>
    );
  }
  if (tab === 'photos') {
    const n = photoCount(f);
    return <>
      <SheetSection title={`Photos · ${n}`}>
        {n ? <div className="grid grid-cols-3 gap-2">{Array.from({ length: n }, (_, i) => <span key={i} className="aspect-[4/3] rounded-lg bg-[#F5F5F5] flex items-center justify-center text-[#A3A3A3]"><ImageSquare size={20} /></span>)}</div>
          : <p className="text-sm text-[#737373]">No photos with this report</p>}
      </SheetSection>
      {n > 0 && <SheetSection title="From" rows={[['Uploaded by', reporter], ['When', f.reported ?? 'Earlier']]} />}
    </>;
  }
  /* Overview: Logged → Assigned → On site → Fixed, then the job's details. */
  const onSite = f.status === 'Fixed' || (f.stage ?? 0) >= 3;
  const prog = [
    { title: 'Logged', sub: `${reporter} · ${f.reported ?? 'Earlier'}`, done: true },
    { title: 'Assigned', sub: f.assignee ? f.assignee : 'Nobody yet', done: !!f.assignee },
    { title: 'On site', sub: f.status === 'On hold' ? 'On hold' : onSite ? 'Engineer on site' : f.assignee ? 'Visit booked' : undefined, done: onSite },
    { title: 'Fixed', sub: f.status === 'Fixed' ? `Fixed in ${f.fixedIn ?? '—'}` : undefined, done: f.status === 'Fixed' },
  ];
  const now = prog.findIndex((x) => !x.done);
  return <>
    {notes.length > 0 && <div className="space-y-2 mb-3">{notes}</div>}
    <SheetSection title={`Progress · ${prog.filter((x) => x.done).length} / ${prog.length}`}>
      {prog.map((x, i) => (
        <SheetRow key={x.title} lead={x.done ? STEP_ICON.done : i === now ? STEP_ICON.now : STEP_ICON.todo}
          title={<span className={x.done || i === now ? undefined : 'text-[#737373]'}>{x.title}</span>} sub={x.sub} />
      ))}
    </SheetSection>
    <TriageCard f={f} />
    <SheetSection title="Details" rows={[
      ['Room', isRad ? '3.14.C · Standard single' : f.rooms ? `Block C · ${f.rooms} rooms` : f.where.split(' · ')[1] ?? f.where],
      ...(isRad ? [['Asset', 'RAD-C214-01 · fitted 2019'], ['Last job here', 'MT-088 · bled radiator · Jan 2026']] as [string, ReactNode][] : []),
      ['Report', f.report ?? `${f.title}. Please could someone take a look?`],
    ]} />
  </>;
}

/** Triage (PRD R5.3, Figma 4383:20573): category, priority, assignee, outside contractor and visit, with Edit. */
function TriageCard({ f }: { f: Fault }) {
  const [editing, setEditing] = useState(false);
  const [pl, pt] = PRIORITY_PRD[f.priority];
  const cats = useSetup((s) => s.categories);
  const firm = contractorOf(f);
  const staff = f.assignee && !FIRMS.includes(f.assignee) ? f.assignee : undefined;
  return <>
    <SheetSection title="Triage" action={<Button variant="ghost" size="sm" icon={null} onClick={() => setEditing(true)}>Edit</Button>} rows={[
      ['Category', categoryOf(f, cats)],
      ['Priority', <Pill key="p" tone={pt}>{pl}</Pill>],
      ['Assigned to', staff ? <span key="a" className="flex items-center gap-2"><Avatar name={staff} size={20} />{staff}</span> : <span key="a" className="text-[#737373]">Unassigned</span>],
      ['Outside contractor', firm ?? <span key="c" className="text-[#737373]">None</span>],
      ['Visit', visitOf(f) ?? <span key="v" className="text-[#737373]">Not booked</span>],
    ]} />
    {editing && <TriageEdit f={f} onClose={() => setEditing(false)} />}
  </>;
}
function TriageEdit({ f, onClose }: { f: Fault; onClose: () => void }) {
  const { update } = useRms();
  const faults = useRms((s) => s.faults);
  const people = [...new Set(faults.map((x) => x.assignee).filter((a): a is string => !!a && !FIRMS.includes(a)))].sort();
  const cats = useSetup((s) => s.categories);
  const current = categoryOf(f, cats);
  /* Switched-off categories can't be picked, but the repair's own one stays in the list. */
  const options = cats.filter((c) => c.on || c.name === current);
  const [category, setCategory] = useState(current);
  const [priority, setPriority] = useState<Priority>(f.priority);
  const [assignee, setAssignee] = useState(f.assignee && !FIRMS.includes(f.assignee) ? f.assignee : '');
  const [contractor, setContractor] = useState(contractorOf(f) ?? '');
  const [visit, setVisit] = useState(visitOf(f) ?? '');
  const save = () => {
    update('faults', f.id, { category, priority, assignee: assignee || undefined, contractor: contractor.trim() || undefined, visit: visit.trim() || undefined });
    toast.success(`${repairRef(f)} updated`);
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Edit triage" width={480}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={null} onClick={save}>Save</Button></>}>
      <Field label="Category"><Select value={category} onChange={(e) => setCategory(e.target.value)}>{options.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}</Select></Field>
      <Field label="Priority"><Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>{(['Urgent', 'High', 'Normal'] as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY_PRD[p][0]}</option>)}</Select></Field>
      <Field label="Assigned to"><Select value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="">Unassigned</option>{people.map((p) => <option key={p} value={p}>{p}</option>)}</Select></Field>
      <Field label="Outside contractor"><Input value={contractor} onChange={(e) => setContractor(e.target.value)} placeholder="None" /></Field>
      <Field label="Visit"><Input value={visit} onChange={(e) => setVisit(e.target.value)} placeholder="e.g. Tue 12 Oct, morning" /></Field>
    </Modal>
  );
}

function AssignSheet({ f, open, onClose, onDone }: { f: Fault; open: boolean; onClose: () => void; onDone: (name: string, closeTask: boolean) => void }) {
  const { update } = useRms();
  const once = useOnce();
  const breached = f.slaMins < 0;
  const opts = breached
    ? [{ id: 'Northern Heating Ltd', title: 'Northern Heating Ltd · in 2h', sub: 'Contractor · £120 out-of-hours call-out · needs manager approval over £100', avatar: undefined as string | undefined, right: undefined as ReactNode },
      { id: 'Dave Hughes', title: 'Dave Hughes · from 18:00', sub: `In-house · residents without hot water for 7 more hours`, avatar: undefined, right: undefined }]
    : [{ id: 'Dave Hughes', title: 'Dave Hughes', sub: `In-house plumber · 2 jobs today · at ${f.where.split(' · ')[0]} now`, avatar: 'Dave Hughes', right: <Pill tone="green" icon={Timer}>Free from 13:00</Pill> },
      { id: 'Northern Heating Ltd', title: 'Northern Heating Ltd', sub: 'Contractor · £85 call-out · next day', avatar: 'Northern Heating', right: <Pill tone="grey" outline icon={FileText}>Contract</Pill> },
      { id: 'Estates helpdesk', title: 'Estates helpdesk', sub: 'Operator estates team · 3–5 days', avatar: 'Estates Services', right: undefined }];
  const [who, setWho] = useState(opts[0].id);
  const [visit, setVisit] = useState('Today, 14:00–16:00');
  const [sla, setSla] = useState(f.priority === 'Urgent' ? '24 hours · urgent' : '5 days · normal');
  const [enter, setEnter] = useState(true);
  const [tell, setTell] = useState(true);
  const first = (f.reporter ?? 'the resident').split(' ')[0];
  const [note, setNote] = useState(f.id === 'm1' ? 'Valve at the bottom of the radiator under the window. Bring a replacement TRV valve, it was bled in January.' : '');
  const needsOk = breached && who === 'Northern Heating Ltd';
  const short = who === 'Northern Heating Ltd' ? 'Northern Heating' : who;

  const submit = () => once(() => {
    onClose();
    if (needsOk) {
      toast('Asked Aisha Khan to approve £120', { description: 'She gets it on her phone. The job goes out as soon as she says yes.' });
      setTimeout(() => {
        const undo = useRms.getState().update('faults', f.id, {
          assignee: 'Northern Heating Ltd', status: 'In progress', stage: 2, approvedNote: 'Aisha Khan approved £120 at 11:02',
          sub: 'Ustinov · Block C · 24 rooms · Northern Heating Ltd · arriving 13:10',
        });
        onDone('Northern Heating Ltd', false);
        undoToast('Northern Heating assigned · 24 residents told the arrival time', undo);
      }, 2200);
      return;
    }
    const undo = update('faults', f.id, { assignee: who, status: 'In progress', stage: 2 });
    const closeTask = f.id === 'm1' && useDb.getState().tasks.some((t) => t.id === 't1' && !t.done);
    onDone(who, closeTask);
    undoToast(`${f.ref} assigned to ${short.split(' ')[0] === 'Estates' ? 'the Estates helpdesk' : short}${tell && f.reporter ? ` · ${first} told the visit time` : ''}`, () => {
      undo();
      if (closeTask) useDb.getState().patch('tasks', (ts) => ts.map((t) => (t.id === 't1' ? { ...t, done: false } : t)));
    });
  });

  return (
    <PanelModal open={open} onClose={onClose} eyebrow={`Assign ${f.ref}`} icon={faultIcon[f.icon]} title={f.title.replace(' onto the floor', '')} meta={f.where} width={600}
      right={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={null} onClick={submit}>{needsOk ? 'Ask Aisha and assign' : `Assign to ${who === 'Estates helpdesk' ? 'Estates' : short.split(' ')[0]}`}</Button></>}>
      {breached && <div className="mb-3"><Note tone="red" icon={UserMinus} title="No in-house plumber free before 18:00">The contractor can come in 2 hours at the out-of-hours rate.</Note></div>}
      <SheetSection title="Who fixes it">
        <div role="radiogroup" aria-label="Who fixes it">{opts.map((o) => <RadioRow key={o.id} checked={who === o.id} onClick={() => setWho(o.id)} title={o.title} sub={o.sub} avatar={o.avatar} right={o.right} />)}</div>
      </SheetSection>
      {breached ? (
        <SheetSection title="Approval">
          <Select aria-label="Approver" defaultValue="Aisha Khan · Property manager"><option>Aisha Khan · Property manager</option><option>Mark Dunn · Deputy property manager</option></Select>
        </SheetSection>
      ) : (
        <>
          <SheetSection title="Visit">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Time slot"><Select value={visit} onChange={(e) => setVisit(e.target.value)}>{['Today, 14:00–16:00', 'Today, 16:00–18:00', 'Tomorrow, 09:00–11:00'].map((v) => <option key={v}>{v}</option>)}</Select></Field>
            <Field label="Deadline"><Select value={sla} onChange={(e) => setSla(e.target.value)}>{['24 hours · urgent', '2 days · high', '5 days · normal'].map((v) => <option key={v}>{v}</option>)}</Select></Field>
          </div>
          </SheetSection>
          {f.reporter && <SheetSection title="Resident">
          <ToggleRow title={`Enter if ${first} is out`} sub={f.id === 'm1' ? 'He allowed it in the report · 24h notice waived for urgent jobs' : '24h notice is sent first'} checked={enter} onChange={setEnter} />
          <ToggleRow title={`Tell ${first} the visit time`} sub="Email and the resident portal" checked={tell} onChange={setTell} />
          </SheetSection>}
          <SheetSection title={`Note for ${who === 'Estates helpdesk' ? 'Estates' : short.split(' ')[0]}`}>
            <Textarea aria-label="Note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </SheetSection>
        </>
      )}
    </PanelModal>
  );
}

