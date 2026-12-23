import { useState } from 'react';
import { toast } from 'sonner';
import { Buildings, CaretRight } from '../../../components/icons';
import { Button, Field, Input, Pill, Sheet, SheetHero, SheetSection, Textarea, cx, listNav } from '../../../components/ui';
import { EditLink } from '../../inventory/common';
import { Section } from '../../workspace/Settings';
import { Modal, useOnce } from '../kit';
import { useOpen } from '../../hooks';
import { audienceCount } from '../../../data/residents';
import { SETUP_HALLS, deskReady, missingOf, useSetup, type Desk, type Office } from '../../../data/setup';

/* R9.1 Desks and contacts: the customer-wide accommodation office (the fallback contact), then one desk and one
   emergency message per property. A property is ready once it has desk contacts (name + phone) and a message. */

const EMPTY: Desk = { name: '', phone: '', email: '', hours: '', emergency: '' };
const looksLikeEmail = (v: string) => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const statusPill = (ready: boolean) => (ready ? <Pill tone="green">Ready</Pill> : <Pill tone="amber">Not ready</Pill>);

type Row = { id: string; desk: Desk | undefined };

/** The row's grey second line: the desk contacts, then what is still missing (so no separate "missing" text). */
const metaOf = (d: Desk | undefined): string => {
  const has = !!(d?.name.trim() && d.phone.trim());
  const parts = [has ? `${d!.name} · ${d!.phone}` : 'No desk contacts'];
  if (!d?.emergency.trim()) parts.push('No emergency message');
  return parts.join(' · ');
};

export function DesksTab() {
  const office = useSetup((s) => s.office);
  const desks = useSetup((s) => s.desks);
  const [open, setOpen] = useOpen();
  const [editing, setEditing] = useState(false);
  const rows: Row[] = SETUP_HALLS.map((h) => ({ id: h, desk: desks[h] }));
  const cur = rows.find((r) => r.id === open);
  const notReady = rows.filter((r) => !deskReady(r.desk)).length;
  return (
    <>
      <Section title={office.name} sub="Fallback contact for properties not set up" action={<EditLink onClick={() => setEditing(true)}>Edit</EditLink>}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          {([['Phone', office.phone], ['Email', office.email], ['Opening hours', office.hours], ['Emergency number', office.emergency]] as const).map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs leading-4 text-[#737373]">{k}</dt>
              <dd className={cx('mt-1 truncate text-sm leading-5', v ? 'text-[#0A0A0A]' : 'text-[#737373]')} title={v || undefined}>{v || 'Not set'}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Properties" sub={notReady ? `${notReady} of ${rows.length} not ready` : `All ${rows.length} ready`}>
        <ul className="-m-4 divide-y divide-[#F0F0F0]">
          {rows.map((r) => {
            const ready = deskReady(r.desk);
            const sel = r.id === open;
            return (
              <li key={r.id}>
                <button type="button" onClick={() => setOpen(r.id)} aria-current={sel || undefined}
                  className={cx('relative w-full min-h-14 px-4 py-2.5 flex items-center gap-3 text-left transition-colors', sel ? 'bg-[#F5F9FF] before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-[#1F45E0]' : 'hover:bg-[#FAFAFA]')}>
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-sm leading-5 font-medium text-[#0A0A0A]">{r.id}</div>
                    <div className="mt-0.5 truncate text-xs leading-4 text-[#737373]">{metaOf(r.desk)}</div>
                  </div>
                  <span className="shrink-0 w-20 flex">{statusPill(ready)}</span>
                  <CaretRight size={16} className="shrink-0 text-[#A3A3A3]" />
                </button>
              </li>
            );
          })}
        </ul>
      </Section>
      {cur && <DeskSheet key={cur.id} hall={cur.id} nav={listNav(rows, (x) => x.id === cur.id, (x) => setOpen(x.id))} onClose={() => setOpen(null)} />}
      {editing && <OfficeModal office={office} onClose={() => setEditing(false)} />}
    </>
  );
}

/* ---------------- Property sheet: desk contacts + emergency message ---------------- */
function DeskSheet({ hall, nav, onClose }: { hall: string; nav: ReturnType<typeof listNav>; onClose: () => void }) {
  const saved = useSetup((s) => s.desks[hall]);
  const setDesk = useSetup((s) => s.setDesk);
  const once = useOnce();
  const [d, setD] = useState<Desk>({ ...EMPTY, ...saved });
  const [tried, setTried] = useState(false);
  const errs = {
    name: !d.name.trim() ? 'Add the desk’s name' : undefined,
    phone: !d.phone.trim() ? 'Add a phone number' : undefined,
    email: !looksLikeEmail(d.email) ? 'Enter a valid email' : undefined,
  };
  const e = (k: keyof typeof errs) => (tried ? errs[k] : undefined);
  const set = (k: keyof Desk) => (ev: { target: { value: string } }) => setD((x) => ({ ...x, [k]: ev.target.value }));
  const ready = deskReady(saved);
  const residents = audienceCount(hall, 'All residents');
  const missing = missingOf(saved);

  const save = () => once(() => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    const next: Desk = { name: d.name.trim(), phone: d.phone.trim(), email: d.email.trim(), hours: d.hours.trim(), emergency: d.emergency.trim() };
    setDesk(hall, next);
    toast.success(`${hall} saved · ${deskReady(next) ? 'Ready' : 'Not ready'}`);
    onClose();
  });

  return (
    <Sheet open onClose={onClose} nav={nav} width={520} title="Property"
      footer={<><Button icon={null} className="ml-auto" onClick={onClose}>Cancel</Button><Button variant="primary" icon={null} onClick={save}>Save</Button></>}>
      <SheetHero icon={Buildings} name={hall} meta={`${residents.toLocaleString('en-GB')} residents${missing ? ` · ${missing}` : ''}`}>
        {statusPill(ready)}
      </SheetHero>
      <SheetSection title="Desk">
        <div className="grid grid-cols-2 gap-3 items-start">
          <Field label="Desk name" error={e('name')}><Input value={d.name} onChange={set('name')} aria-invalid={!!e('name') || undefined} placeholder="e.g. Collingwood porters" /></Field>
          <Field label="Phone" error={e('phone')}><Input type="tel" value={d.phone} onChange={set('phone')} aria-invalid={!!e('phone') || undefined} placeholder="e.g. 0191 334 5000" /></Field>
          <Field label="Email (optional)" error={e('email')}><Input type="email" value={d.email} onChange={set('email')} aria-invalid={!!e('email') || undefined} /></Field>
          <Field label="Opening hours (optional)"><Input value={d.hours} onChange={set('hours')} placeholder="e.g. Mon–Fri 09:00–17:00" /></Field>
        </div>
      </SheetSection>
      <SheetSection title="Emergency message">
        <Textarea aria-label="Emergency message" rows={4} maxLength={600} value={d.emergency} onChange={set('emergency')} placeholder="e.g. Fire, flood or a threat to safety: call 999 first, then the desk." />
        <p className="mt-1.5 text-xs leading-4 text-[#737373]">Shown to this property’s residents.</p>
      </SheetSection>
    </Sheet>
  );
}

/* ---------------- Accommodation office: centred edit dialog ---------------- */
function OfficeModal({ office, onClose }: { office: Office; onClose: () => void }) {
  const setOffice = useSetup((s) => s.setOffice);
  const once = useOnce();
  const [o, setO] = useState<Office>(office);
  const [tried, setTried] = useState(false);
  const errs = {
    name: !o.name.trim() ? 'Add a name' : undefined,
    phone: !o.phone.trim() ? 'Add a phone number' : undefined,
    email: !looksLikeEmail(o.email) ? 'Enter a valid email' : undefined,
    emergency: !o.emergency.trim() ? 'Add an emergency number' : undefined,
  };
  const e = (k: keyof typeof errs) => (tried ? errs[k] : undefined);
  const set = (k: keyof Office) => (ev: { target: { value: string } }) => setO((x) => ({ ...x, [k]: ev.target.value }));
  const save = () => once(() => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    setOffice({ name: o.name.trim(), phone: o.phone.trim(), email: o.email.trim(), hours: o.hours.trim(), emergency: o.emergency.trim() });
    toast.success(`${o.name.trim()} saved`);
    onClose();
  });
  return (
    <Modal open onClose={onClose} title="Fallback contact"
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={null} onClick={save}>Save</Button></>}>
      <Field label="Name" error={e('name')}><Input value={o.name} onChange={set('name')} aria-invalid={!!e('name') || undefined} /></Field>
      <div className="grid grid-cols-2 gap-3 items-start">
        <Field label="Phone" error={e('phone')}><Input type="tel" value={o.phone} onChange={set('phone')} aria-invalid={!!e('phone') || undefined} /></Field>
        <Field label="Email (optional)" error={e('email')}><Input type="email" value={o.email} onChange={set('email')} aria-invalid={!!e('email') || undefined} /></Field>
        <Field label="Opening hours (optional)"><Input value={o.hours} onChange={set('hours')} /></Field>
        <Field label="Emergency number" error={e('emergency')}><Input type="tel" value={o.emergency} onChange={set('emergency')} aria-invalid={!!e('emergency') || undefined} /></Field>
      </div>
    </Modal>
  );
}
