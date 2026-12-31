import { useState } from 'react';
import { toast } from 'sonner';
import { Buildings } from '../../../components/icons';
import { Button, Field, IconTile, Input, Pill, Sheet, SheetHero, SheetSection, Table, Textarea, cx, listNav } from '../../../components/ui';
import { EditLink, PanelModal } from '../../inventory/common';
import { useOnce } from '../kit';
import { HoursField, PhoneField, looksLikePhone } from './contactFields';
import { useOpen } from '../../hooks';
import { audienceCount } from '../../../data/residents';
import { SETUP_HALLS, deskReady, missingOf, useSetup, type Desk, type Office } from '../../../data/setup';

/* R9.1 Desks and contacts: the customer-wide accommodation office (the fallback contact), then one desk and one
   emergency message per property. A property is ready once it has desk contacts (name + phone) and a message. */

const EMPTY: Desk = { name: '', phone: '', email: '', hours: '', emergency: '' };
const MESSAGE_MAX = 600;
const looksLikeEmail = (v: string) => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const statusPill = (ready: boolean) => (ready ? <Pill tone="green">Ready</Pill> : <Pill tone="amber">Not ready</Pill>);

type Row = { id: string; desk: Desk | undefined };

/** A detail a property needs before it is ready: amber when missing. Optional ones fall back to a grey dash. */
const needed = (v: string | undefined) => (v?.trim() ? <span className="block truncate text-[#525252]" title={v}>{v}</span> : <span className="text-[#A16207]">Not set</span>);
const optional = (v: string | undefined) => (v?.trim() ? <span className="block truncate text-[#525252]" title={v}>{v}</span> : '—');

export function DesksTab() {
  const office = useSetup((s) => s.office);
  const desks = useSetup((s) => s.desks);
  const [open, setOpen] = useOpen();
  const [editing, setEditing] = useState(false);
  const rows: Row[] = SETUP_HALLS.map((h) => ({ id: h, desk: desks[h] }));
  const cur = rows.find((r) => r.id === open);
  return (
    <>
      {/* The fallback contact is a card of its own (who it is and Edit on top, its four details below), so it doesn't
          read as a row of the table. The properties run full width under it, one detail per column, so a gap shows in
          the column it belongs to. Narrow windows drop the two optional columns. */}
      <div className="shrink-0 px-[var(--tx,16px)] pt-1 pb-6">
        <section aria-label={office.name} className="rounded-xl border border-[#E5E5E5] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] overflow-hidden">
          <header className="min-h-[60px] px-4 py-2.5 flex items-center gap-3 bg-[#FAFAFA] border-b border-[#E5E5E5]">
            <IconTile icon={Buildings} size={36} />
            <div className="flex-1 min-w-0">
              <h2 className="truncate text-sm leading-5 font-medium text-[#0A0A0A]" title={office.name}>{office.name}</h2>
              <p className="mt-0.5 text-xs leading-4 text-[#737373]">Fallback contact for properties not set up</p>
            </div>
            <EditLink onClick={() => setEditing(true)}>Edit</EditLink>
          </header>
          {/* 1px gaps over a grey ground draw the rules, in one row or two. */}
          <dl className="grid grid-cols-2 min-[1280px]:grid-cols-4 gap-px bg-[#EBEBEB]">
            {([['Phone', office.phone], ['Emergency number', office.emergency], ['Email', office.email], ['Opening hours', office.hours]] as const).map(([k, v]) => (
              <div key={k} className="min-w-0 bg-white px-4 py-3.5">
                <dt className="text-xs leading-4 text-[#737373]">{k}</dt>
                <dd className={cx('mt-1 truncate text-sm leading-5', v ? 'font-medium text-[#0A0A0A]' : 'text-[#737373]')} title={v || undefined}>{v || 'Not set'}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <Table fill columns={false} footer={false} rows={rows} selected={open ?? undefined} onRow={(r) => setOpen(r.id)}
        cols={[
          { key: 'p', label: 'Property', className: 'max-w-[180px]', render: (r) => <button type="button" onClick={(ev) => { ev.stopPropagation(); setOpen(r.id); }} className="block max-w-full truncate font-medium rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{r.id}</button> },
          { key: 'd', label: 'Desk', className: 'max-w-[220px]', render: (r) => needed(r.desk?.name) },
          { key: 't', label: 'Phone', className: 'w-[128px] whitespace-nowrap', render: (r) => needed(r.desk?.phone) },
          { key: 'e', label: 'Email', className: 'max-w-[280px] max-[1439px]:hidden', render: (r) => optional(r.desk?.email) },
          { key: 'h', label: 'Opening hours', className: 'whitespace-nowrap max-[1199px]:hidden', render: (r) => optional(r.desk?.hours) },
          { key: 'm', label: 'Emergency message', className: 'w-[160px] whitespace-nowrap', render: (r) => needed(r.desk?.emergency.trim() ? 'Added' : '') },
          { key: 's', label: 'Status', className: 'w-[120px]', render: (r) => statusPill(deskReady(r.desk)) },
        ]} />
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
    phone: !d.phone.trim() ? 'Add a phone number' : !looksLikePhone(d.phone) ? 'Enter a valid phone number' : undefined,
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
        {/* One field per row so long values aren't cut off. Values are regular weight, like the message below. */}
        <div className="space-y-4 [&_input]:font-normal">
          <Field label="Desk name" error={e('name')}><Input value={d.name} onChange={set('name')} aria-invalid={!!e('name') || undefined} placeholder="e.g. Collingwood porters" /></Field>
          <PhoneField label="Phone" value={d.phone} onChange={(phone) => setD((x) => ({ ...x, phone }))} error={e('phone')} />
          <Field label="Email (optional)" error={e('email')}><Input type="email" value={d.email} onChange={set('email')} aria-invalid={!!e('email') || undefined} placeholder="e.g. porters@durham.ac.uk" /></Field>
          <HoursField label="Opening hours (optional)" value={d.hours} onChange={(hours) => setD((x) => ({ ...x, hours }))} />
        </div>
      </SheetSection>
      <SheetSection title="Emergency message">
        {/* Grows with the text instead of a drag handle. */}
        <Textarea aria-label="Emergency message" aria-describedby="desk-emergency-hint" className="block resize-none [field-sizing:content]" maxLength={MESSAGE_MAX} value={d.emergency} onChange={set('emergency')} placeholder="e.g. Fire, flood or a threat to safety: call 999 first, then the desk." />
        <div className="mt-1.5 flex justify-between gap-3 text-xs leading-4 text-[#737373]">
          <span id="desk-emergency-hint">Shown to this property’s residents</span>
          <span className="shrink-0 tabular-nums">{d.emergency.length} / {MESSAGE_MAX}</span>
        </div>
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
    phone: !o.phone.trim() ? 'Add a phone number' : !looksLikePhone(o.phone) ? 'Enter a valid phone number' : undefined,
    email: !looksLikeEmail(o.email) ? 'Enter a valid email' : undefined,
    emergency: !o.emergency.trim() ? 'Add an emergency number' : !looksLikePhone(o.emergency) ? 'Enter a valid phone number' : undefined,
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
    <PanelModal open onClose={onClose} width={560} eyebrow="Edit fallback contact" title={office.name}
      right={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={null} onClick={save}>Save</Button></>}>
      <SheetSection title="Details">
        {/* Same fields as the property panel: the two numbers pair up, the long values get a row each.
            Values are medium, as in every Field, so the phone and hours controls match the inputs. */}
        <div className="space-y-4 [&_input]:font-medium [&_button]:font-medium">
          <Field label="Name" error={e('name')}><Input value={o.name} onChange={set('name')} aria-invalid={!!e('name') || undefined} placeholder="e.g. Accommodation office" /></Field>
          <div className="grid grid-cols-2 gap-3 items-start">
            <PhoneField label="Phone" value={o.phone} onChange={(phone) => setO((x) => ({ ...x, phone }))} error={e('phone')} />
            <PhoneField label="Emergency number" value={o.emergency} onChange={(emergency) => setO((x) => ({ ...x, emergency }))} error={e('emergency')} />
          </div>
          <Field label="Email (optional)" error={e('email')}><Input type="email" value={o.email} onChange={set('email')} aria-invalid={!!e('email') || undefined} placeholder="e.g. accommodation@durham.ac.uk" /></Field>
          <HoursField label="Opening hours (optional)" value={o.hours} onChange={(hours) => setO((x) => ({ ...x, hours }))} />
        </div>
      </SheetSection>
    </PanelModal>
  );
}
