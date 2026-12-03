import { useState, type DragEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, CalendarBlank, DotsSixVertical, Info, Lock, Plus, TextT, UploadSimple } from '../../components/icons';
import { Button, Check, Confirm, Dialog, Field, IconTile, Input, Note, Pill, Select, Switch, Tabs, Textarea, cx } from '../../components/ui';
import { useBrand } from '../../components/SharedBrand';
import { SiteFrame, useSite } from './Builder';

/* Booking site › Form: the application form students fill in after they press Apply. One form for every term.
   Steps hold questions and text blocks; Full name and Email are locked (the lease needs the name, sign-in gives the
   email), and Check and submit is always the last step, only its text is edited. Saved with the site's other
   changes and live once published. */

export type Kind = 'short_text' | 'long_text' | 'number' | 'yes_no' | 'choose_one' | 'choose_any' | 'date' | 'file' | 'email' | 'phone' | 'room_choice';
type Role = 'name' | 'email' | 'term' | 'student_id' | 'needs' | 'room_choice';
type Opt = { id: string; label: string };
export type FormField = {
  id: string; type: 'field'; kind: Kind; label: string; help: string; placeholder: string; required: boolean; sensitive: boolean; visible: boolean;
  width: 'full' | 'half'; role?: Role; bank?: string; options?: Opt[]; min?: number | null; max?: number | null;
};
export type FormText = { id: string; type: 'text'; style: 'text' | 'info'; body: string; visible: boolean };
export type Item = FormField | FormText;
export type FormStep = { id: string; title: string; visible: boolean; items: Item[] };
export type AppForm = { steps: FormStep[]; review: string };

export const KIND: Record<Kind, string> = {
  short_text: 'Short text', long_text: 'Long text', number: 'Number', yes_no: 'Yes or no', choose_one: 'Choose one', choose_any: 'Choose any',
  date: 'Date', file: 'File upload', email: 'Email', phone: 'Phone number', room_choice: 'Room choice',
};
const CHOICE: Kind[] = ['choose_one', 'choose_any'];
const PLACEHOLDER: Kind[] = ['short_text', 'long_text', 'number', 'email', 'phone'];
const ROLE_NOTE: Record<Role, string> = {
  name: 'Needed for the lease', email: 'From sign-in', term: 'Sets the term', student_id: 'Used by Allocations', needs: 'A yes shows on the application', room_choice: 'Hall, room type and length',
};

let seq = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const opts = (...l: string[]): Opt[] => l.map((label, i) => ({ id: `o${i}_${label.slice(0, 4)}`, label }));
const fld = (id: string, kind: Kind, label: string, p: Partial<FormField> = {}): FormField => ({
  id, type: 'field', kind, label, help: '', placeholder: '', required: false, sensitive: false, visible: true, width: 'full', ...p,
});
const isLocked = (i: Item) => i.type === 'field' && (i.role === 'name' || i.role === 'email' || i.role === 'term');
/** Steps Bookings needs are always shown and can't be deleted (doc 83): the name and email, the term, Your needs and Your room. */
const lockedStep = (s: FormStep) => s.items.some((i) => isLocked(i) || (i.type === 'field' && (i.role === 'needs' || i.role === 'room_choice')));
/* The step holding the term question always comes first. */
const pinnedStep = (s: FormStep) => s.items.some((i) => i.type === 'field' && i.role === 'term');

/** The question bank: common questions, each added at most once. */
const BANK: { key: string; make: () => FormField }[] = [
  { key: 'dob', make: () => fld(uid('f'), 'date', 'Date of birth', { bank: 'dob', required: true, width: 'half' }) },
  { key: 'nationality', make: () => fld(uid('f'), 'short_text', 'Nationality', { bank: 'nationality', width: 'half' }) },
  { key: 'course', make: () => fld(uid('f'), 'short_text', 'Course', { bank: 'course', placeholder: 'For example: BSc Computer Science' }) },
  { key: 'year', make: () => fld(uid('f'), 'choose_one', 'Year of study', { bank: 'year', options: opts('First year', 'Second year', 'Third year', 'Fourth year or later', 'Postgraduate') }) },
  { key: 'start', make: () => fld(uid('f'), 'date', 'When does your course start?', { bank: 'start' }) },
  { key: 'ec_name', make: () => fld(uid('f'), 'short_text', 'Emergency contact’s name', { bank: 'ec_name', width: 'half' }) },
  { key: 'ec_phone', make: () => fld(uid('f'), 'phone', 'Emergency contact’s phone number', { bank: 'ec_phone', width: 'half' }) },
];

export const TERM_FIELD = fld('f_term', 'choose_one', 'Which term are you applying for?', { role: 'term', required: true, options: opts('2027/28') });

export const FORM_SEED: AppForm = {
  steps: [
    { id: 'st_course', title: 'Course and term', visible: true, items: [
      TERM_FIELD,
      fld('f_course', 'short_text', 'Course', { bank: 'course', required: true, placeholder: 'For example: BSc Computer Science' }),
      fld('f_year', 'choose_one', 'Year of study', { bank: 'year', required: true, options: opts('First year', 'Second year', 'Third year', 'Fourth year or later', 'Postgraduate') }),
    ] },
    { id: 'st_details', title: 'Your details', visible: true, items: [
      fld('f_name', 'short_text', 'Full name', { role: 'name', required: true }),
      fld('f_email', 'email', 'Email', { role: 'email', required: true }),
      fld('f_sid', 'short_text', 'Student ID', { role: 'student_id', required: true, width: 'half', placeholder: '000123456' }),
      fld('f_phone', 'phone', 'Phone number', { width: 'half', required: true }),
      fld('f_dob', 'date', 'Date of birth', { bank: 'dob', required: true, width: 'half' }),
      fld('f_nat', 'short_text', 'Nationality', { bank: 'nationality', width: 'half' }),
    ] },
    { id: 'st_rooms', title: 'Your room', visible: true, items: [
      { id: 't_rooms', type: 'text', style: 'info', body: 'Pick one hall, accommodation type and length. We’ll offer you a room that matches if one is free.', visible: true },
      fld('f_room', 'room_choice', 'Which room would you like?', { role: 'room_choice', required: true }),
      fld('f_friends', 'long_text', 'Anyone you’d like to live with?', { help: 'Their name and student ID. They need to name you too.' }),
    ] },
    { id: 'st_needs', title: 'Your needs', visible: true, items: [
      fld('f_needs', 'yes_no', 'Do you have a disability, medical condition or other need we should know about?', { role: 'needs', required: true, sensitive: true }),
      fld('f_needs_more', 'long_text', 'Tell us more', { sensitive: true, help: 'Only the accommodation team sees this.' }),
      fld('f_docs', 'file', 'Supporting letter', { sensitive: true }),
    ] },
    { id: 'st_contact', title: 'Emergency contact', visible: true, items: [
      fld('f_ec_name', 'short_text', 'Emergency contact’s name', { bank: 'ec_name', required: true, width: 'half' }),
      fld('f_ec_phone', 'phone', 'Emergency contact’s phone number', { bank: 'ec_phone', required: true, width: 'half' }),
    ] },
  ],
  review: 'Check your answers. You can go back and change any of them before you submit.',
};

const itemName = (i: Item) => (i.type === 'field' ? i.label || 'Untitled question' : i.style === 'info' ? 'Information box' : 'Text');
const summary = (s: FormStep) => {
  const f = s.items.filter((i): i is FormField => i.type === 'field' && i.visible);
  return f.length ? f.slice(0, 3).map((x) => x.label).join(', ') + (f.length > 3 ? ` and ${f.length - 3} more` : '') : 'Text only';
};

/** How many form changes differ from the live site: each step added, removed or edited, the step order, the review text. */
export function formChanges(f: AppForm, live: AppForm | undefined) {
  if (!live) return 0;
  const ids = new Set([...f.steps, ...live.steps].map((s) => s.id));
  let n = 0;
  for (const id of ids) if (JSON.stringify(f.steps.find((s) => s.id === id)) !== JSON.stringify(live.steps.find((s) => s.id === id))) n += 1;
  const common = (a: FormStep[], b: FormStep[]) => a.map((s) => s.id).filter((id) => b.some((x) => x.id === id)).join();
  if (common(f.steps, live.steps) !== common(live.steps, f.steps)) n += 1;
  if (f.review !== live.review) n += 1;
  return n;
}

/** Why the form can't go live as it stands. */
export function formProblems(f: AppForm) {
  const out: string[] = [];
  for (const s of f.steps) {
    if (!s.title.trim()) out.push('Name every form step');
    else if (s.visible && !s.items.some((i) => i.visible)) out.push(`Form step ${s.title} shows nothing`);
    for (const i of s.items) {
      if (i.type !== 'field') continue;
      if (!i.label.trim()) out.push(`A question in ${s.title || 'a form step'} has no wording`);
      /* The term question can offer just the one open term; any other choice needs two to choose between. */
      const least = i.role === 'term' ? 1 : 2;
      if (CHOICE.includes(i.kind) && (i.options ?? []).filter((o) => o.label.trim()).length < least) out.push(`${i.label || 'A choice question'} needs ${least === 1 ? 'a named option' : 'two named options'}`);
      if (i.min != null && i.max != null && i.min > i.max) out.push(`${i.label}: the lowest number is above the highest`);
    }
  }
  return [...new Set(out)];
}

/* ---------------- edits ---------------- */
const useForm = () => {
  const { form, fsel, set } = useSite();
  const put = (f: AppForm) => set({ form: f });
  const setStep = (id: string, p: Partial<FormStep>) => put({ ...form, steps: form.steps.map((s) => (s.id === id ? { ...s, ...p } : s)) });
  const setItem = (stepId: string, id: string, p: Partial<FormField> | Partial<FormText>) =>
    put({ ...form, steps: form.steps.map((s) => (s.id === stepId ? { ...s, items: s.items.map((i) => (i.id === id ? ({ ...i, ...p } as Item) : i)) } : s)) });
  const go = (step: string, item: string | null = null) => set({ fsel: { step, item } });
  return { form, fsel, put, setStep, setItem, go };
};
const swap = <T,>(list: T[], at: number, d: -1 | 1) => { const to = at + d; if (to < 0 || to >= list.length) return list; const l = [...list]; [l[at], l[to]] = [l[to], l[at]]; return l; };
const moveTo = <T extends { id: string }>(list: T[], drag: string, onto: string) => {
  if (drag === onto) return list;
  const l = list.filter((x) => x.id !== drag);
  l.splice(l.findIndex((x) => x.id === onto), 0, list.find((x) => x.id === drag)!);
  return l;
};
export const REVIEW = 'review';

const iconBtn = 'size-7 rounded-lg text-gray-600 hover:bg-[#F5F5F5] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const Eyebrow = ({ children }: { children: ReactNode }) => <div className="flex-1 min-w-0 truncate font-mono text-xs font-medium text-[#737373] uppercase">{children}</div>;

/* ---------------- the editor column ---------------- */
export function FormEditor() {
  const { form, fsel, put, setStep, go } = useForm();
  const [drag, setDrag] = useState<string | null>(null);
  const [addingStep, setAddingStep] = useState(false);
  const onReview = fsel.step === REVIEW;
  const step = onReview ? undefined : form.steps.find((s) => s.id === fsel.step) ?? form.steps[0];
  let n = 0;
  const num = new Map(form.steps.map((s) => [s.id, s.visible ? ++n : null]));
  const total = n + 1;
  return (
    <>
      <div className="p-3 flex flex-col gap-1.5">
        {form.steps.map((s) => {
          const sel = !onReview && step?.id === s.id;
          const pin = pinnedStep(s);
          return (
            <div key={s.id} draggable={!pin}
              onDragStart={(e: DragEvent) => { if (pin) return; e.dataTransfer.effectAllowed = 'move'; setDrag(s.id); }}
              onDragOver={(e) => { if (drag && !pin) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); if (drag) put({ ...form, steps: moveTo(form.steps, drag, s.id) }); setDrag(null); }}
              onDragEnd={() => setDrag(null)}
              className={cx('min-h-12 pl-1.5 pr-2.5 py-1.5 rounded-lg border flex items-center gap-2 transition-colors',
                sel ? 'border-[#93C5FD] bg-[#EFF6FF]' : 'border-line bg-white hover:border-[#D4D4D4]', drag === s.id && 'opacity-40')}>
              {pin ? <span className="w-3.5 shrink-0" /> : <DotsSixVertical size={14} className="text-[#7C8391] cursor-grab shrink-0" />}
              <span className="w-4 shrink-0 text-center font-mono text-xs text-[#737373] tabular-nums">{num.get(s.id) ?? '–'}</span>
              <button type="button" onClick={() => go(s.id)} aria-current={sel ? 'step' : undefined} className="flex-1 min-w-0 text-left focus-visible:outline-none">
                <span className={cx('block text-sm truncate', s.visible ? 'text-ink font-medium' : 'text-gray-500')}>{s.title || 'Untitled step'}</span>
                <span className="block text-xs text-[#737373] truncate">{s.visible ? summary(s) : 'Hidden · students skip it'}</span>
              </button>
              {lockedStep(s)
                ? <span title={pin ? 'Always first: it holds the term' : 'Always shown: Bookings needs this step'} className="shrink-0 w-9 flex justify-center text-[#A3A3A3]"><Lock size={14} /></span>
                : <Switch checked={s.visible} label={`Show step ${s.title}`} onChange={(v) => setStep(s.id, { visible: v })} />}
            </div>
          );
        })}
        <div className={cx('min-h-12 pl-1.5 pr-2.5 py-1.5 rounded-lg border flex items-center gap-2 transition-colors', onReview ? 'border-[#93C5FD] bg-[#EFF6FF]' : 'border-line bg-white hover:border-[#D4D4D4]')}>
          <span className="w-3.5 shrink-0" />
          <span className="w-4 shrink-0 text-center font-mono text-xs text-[#737373] tabular-nums">{total}</span>
          <button type="button" onClick={() => go(REVIEW)} aria-current={onReview ? 'step' : undefined} className="flex-1 min-w-0 text-left focus-visible:outline-none">
            <span className="block text-sm text-ink font-medium">Check and submit</span>
            <span className="block text-xs text-[#737373]">Always the last step</span>
          </button>
          <span className="shrink-0 w-9 flex justify-center text-[#A3A3A3]"><Lock size={14} /></span>
        </div>
        <Button icon={Plus} onClick={() => setAddingStep(true)}>Add step</Button>
      </div>
      <div className="border-t border-line p-4">
        {onReview ? (
          <>
            <div className="flex items-center gap-1 mb-3 h-7"><Eyebrow>Step {total} of {total} · Check and submit</Eyebrow></div>
            <Field label="Text at the top" hint="Students see every answer under it before they submit.">
              <Textarea rows={3} value={form.review} onChange={(e) => put({ ...form, review: e.target.value })} />
            </Field>
          </>
        ) : step ? <StepEditor key={step.id} step={step} number={num.get(step.id) ?? null} total={total} /> : <p className="text-sm text-[#737373]">Add a step to start.</p>}
      </div>
      {addingStep && <AddStepDialog after={step?.id ?? form.steps[form.steps.length - 1]?.id ?? ''} onClose={() => setAddingStep(false)} />}
    </>
  );
}

function StepEditor({ step, number, total }: { step: FormStep; number: number | null; total: number }) {
  const { form, fsel, put, setStep, go } = useForm();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Item | 'step' | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const at = form.steps.findIndex((s) => s.id === step.id);
  const locked = lockedStep(step);
  const pin = pinnedStep(step);
  const top = form.steps[0] && pinnedStep(form.steps[0]) ? 1 : 0;
  const remove = () => {
    if (deleting === 'step') {
      const rest = form.steps.filter((s) => s.id !== step.id);
      put({ ...form, steps: rest });
      go(rest[Math.max(0, at - 1)]?.id ?? REVIEW);
      toast.success(`Step ${step.title} deleted`);
    } else if (deleting) {
      setStep(step.id, { items: step.items.filter((i) => i.id !== deleting.id) });
      go(step.id);
      toast.success(`${itemName(deleting)} removed`);
    }
    setDeleting(null);
  };
  return (
    <>
      <div className="flex items-center gap-1 mb-3">
        <Eyebrow>{number ? `Step ${number} of ${total}` : 'Hidden step'}</Eyebrow>
        <button type="button" aria-label={`Move step ${step.title} up`} disabled={pin || at <= top} onClick={() => put({ ...form, steps: swap(form.steps, at, -1) })} className={iconBtn}><ArrowUp size={14} /></button>
        <button type="button" aria-label={`Move step ${step.title} down`} disabled={pin || at === form.steps.length - 1} onClick={() => put({ ...form, steps: swap(form.steps, at, 1) })} className={iconBtn}><ArrowDown size={14} /></button>
      </div>
      <div className="flex flex-col gap-3">
        <Field label="Step name"><Input value={step.title} maxLength={60} onChange={(e) => setStep(step.id, { title: e.target.value })} /></Field>
        <div className="flex flex-col gap-2">
          {step.items.map((item, i) => {
            const open = fsel.item === item.id;
            const lk = isLocked(item);
            return (
              <div key={item.id}
                onDragOver={(e) => { if (drag) e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); if (drag) setStep(step.id, { items: moveTo(step.items, drag, item.id) }); setDrag(null); }}
                className={cx('rounded-lg border bg-white transition-colors', open ? 'border-[#93C5FD]' : 'border-line hover:border-[#D4D4D4]', drag === item.id && 'opacity-40', !item.visible && 'bg-[#FAFAFA]')}>
                <div className="flex items-center gap-2.5 pl-2 pr-2.5 py-3">
                  <span draggable onDragStart={(e: DragEvent) => { e.dataTransfer.effectAllowed = 'move'; setDrag(item.id); }} onDragEnd={() => setDrag(null)} className="shrink-0 cursor-grab">
                    <DotsSixVertical size={14} className="text-[#7C8391]" />
                  </span>
                  <button type="button" aria-expanded={open} onClick={() => go(step.id, open ? null : item.id)} className="flex-1 min-w-0 text-left focus-visible:outline-none">
                    <span className="block text-xs leading-4 text-[#737373] truncate">
                      {/* One quiet line, not a row of pills: kind, source, required, sensitive (2026-12-03). */}
                      {item.type === 'field'
                        ? [KIND[item.kind], item.bank ? 'question bank' : item.role ? '' : 'your own', item.required && !lk ? 'required' : '', item.sensitive ? 'sensitive' : ''].filter(Boolean).join(' · ')
                        : item.style === 'info' ? 'Information box' : 'Text'}
                    </span>
                    <span className={cx('block mt-1 text-sm leading-5 truncate', item.visible ? 'text-ink font-medium' : 'text-gray-500')}>{item.type === 'field' ? itemName(item) : item.body || 'Empty text'}</span>
                    {!item.visible && <span className="mt-2 flex"><Pill tone="grey">Hidden</Pill></span>}
                  </button>
                  {lk && <Lock size={14} className="shrink-0 text-[#A3A3A3]" aria-label="Always on" />}
                  {open && <>
                    <button type="button" aria-label={`Move ${itemName(item)} up`} disabled={i === 0} onClick={() => setStep(step.id, { items: swap(step.items, i, -1) })} className={iconBtn}><ArrowUp size={14} /></button>
                    <button type="button" aria-label={`Move ${itemName(item)} down`} disabled={i === step.items.length - 1} onClick={() => setStep(step.id, { items: swap(step.items, i, 1) })} className={iconBtn}><ArrowDown size={14} /></button>
                  </>}
                </div>
                {open && (
                  <div className="border-t border-line p-3 flex flex-col gap-3">
                    {item.type === 'field' && item.role && <p className="text-xs text-[#737373]">{ROLE_NOTE[item.role]}.</p>}
                    {/* Toggles in order Required, Shown, Sensitive; the divider comes after them (2026-12-03). */}
                    {(() => {
                      const shown = lk ? null : <div className="flex items-center gap-3"><span className="flex-1 text-sm font-medium">Shown</span><Switch checked={item.visible} label="Shown" onChange={(v) => setVisible(step.id, item.id, v)} /></div>;
                      return item.type === 'field' ? <FieldSettings stepId={step.id} field={item} shown={shown} /> : <><TextSettings stepId={step.id} block={item} />{shown}</>;
                    })()}
                    {!lk && <div className="border-t border-line pt-3 flex flex-col gap-3">
                      <Field label="Move to step">
                        <Select value={step.id} onChange={(e) => {
                          const to = e.target.value;
                          put({ ...form, steps: form.steps.map((s) => (s.id === step.id ? { ...s, items: s.items.filter((x) => x.id !== item.id) } : s.id === to ? { ...s, items: [...s.items, item] } : s)) });
                          go(to, item.id);
                          toast.success(`${itemName(item)} moved to ${form.steps.find((s) => s.id === to)?.title}`);
                        }}>
                          {form.steps.map((s) => <option key={s.id} value={s.id}>{s.title || 'Untitled step'}</option>)}
                        </Select>
                      </Field>
                      <Button variant="danger-ghost" size="sm" className="self-start -ml-2" onClick={() => setDeleting(item)}>Remove</Button>
                    </div>}
                  </div>
                )}
              </div>
            );
          })}
          {!step.items.length && <p className="text-sm text-[#737373] py-2">Nothing in this step yet.</p>}
        </div>
        <Button icon={Plus} onClick={() => setAdding(true)}>Add a question or text</Button>
        {!locked && <Button variant="danger-ghost" size="sm" className="self-start -ml-2" onClick={() => setDeleting('step')}>Delete step</Button>}
      </div>
      {adding && <AddItemDialog step={step} onClose={() => setAdding(false)} />}
      <Confirm open={!!deleting} onClose={() => setDeleting(null)} danger
        title={deleting === 'step' ? `Delete the step ${step.title}?` : `Remove ${deleting ? itemName(deleting) : ''}?`}
        sub={`${deleting === 'step' ? 'Its questions go with it once you publish.' : 'New applicants won’t see it once you publish.'} Answers already given stay on each application.`}
        confirm={deleting === 'step' ? 'Delete step' : 'Remove'} onConfirm={remove} />
    </>
  );
}
const setVisible = (stepId: string, id: string, visible: boolean) => {
  const { form, set } = useSite.getState();
  set({ form: { ...form, steps: form.steps.map((s) => (s.id === stepId ? { ...s, items: s.items.map((i) => (i.id === id ? { ...i, visible } : i)) } : s)) } });
};

function FieldSettings({ stepId, field, shown }: { stepId: string; field: FormField; shown?: ReactNode }) {
  const { setItem } = useForm();
  const set = (p: Partial<FormField>) => setItem(stepId, field.id, p);
  const lk = isLocked(field);
  const o = field.options ?? [];
  return (
    <>
      <Field label="Question" hint="Rewording changes it for new answers only."><Input value={field.label} maxLength={200} onChange={(e) => set({ label: e.target.value })} /></Field>
      <Field label="Help text (optional)"><Input value={field.help} maxLength={300} onChange={(e) => set({ help: e.target.value })} /></Field>
      {PLACEHOLDER.includes(field.kind) && <Field label="Example in the box (optional)"><Input value={field.placeholder} maxLength={100} onChange={(e) => set({ placeholder: e.target.value })} /></Field>}
      <Field label="Width" hint={field.width === 'half' ? 'Two half-width questions sit side by side on wide screens.' : undefined}>
        {/* Radios, as Pages' "Show" choice (2026-12-03). */}
        <div className="flex gap-5" role="radiogroup" aria-label="Width">
          {(['full', 'half'] as const).map((w) => (
            <label key={w} className="h-6 flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input type="radio" name={`width-${field.id}`} checked={field.width === w} onChange={() => set({ width: w })} className="size-4 accent-[#2563EB]" />
              {w === 'full' ? 'Full' : 'Half'}
            </label>
          ))}
        </div>
      </Field>
      {CHOICE.includes(field.kind) && (
        <div className="flex flex-col gap-2">
          <div className="text-sm font-medium">Options</div>
          {o.map((x, k) => (
            <div key={x.id} className="flex items-center gap-1">
              <Input aria-label={`Option ${k + 1}`} value={x.label} maxLength={100} onChange={(e) => set({ options: o.map((y) => (y.id === x.id ? { ...y, label: e.target.value } : y)) })} />
              <button type="button" aria-label={`Move option ${k + 1} up`} disabled={k === 0} onClick={() => set({ options: swap(o, k, -1) })} className={iconBtn}><ArrowUp size={14} /></button>
              <button type="button" aria-label={`Remove option ${k + 1}`} disabled={o.length <= 2} onClick={() => set({ options: o.filter((y) => y.id !== x.id) })} className={cx(iconBtn, 'text-[#C11F14]')}>×</button>
            </div>
          ))}
          <Button size="sm" icon={Plus} className="self-start" disabled={o.length >= 50} onClick={() => set({ options: [...o, { id: uid('o'), label: `Option ${o.length + 1}` }] })}>Add an option</Button>
        </div>
      )}
      {field.kind === 'number' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Lowest (optional)"><Input type="number" value={field.min ?? ''} onChange={(e) => set({ min: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
          <Field label="Highest (optional)" error={field.min != null && field.max != null && field.min > field.max ? 'Below the lowest' : undefined}>
            <Input type="number" value={field.max ?? ''} onChange={(e) => set({ max: e.target.value === '' ? null : Number(e.target.value) })} />
          </Field>
        </div>
      )}
      {field.kind === 'file' && <p className="text-xs text-[#737373]">A PDF, JPEG or PNG up to 10 MB, kept private.</p>}
      {field.kind === 'room_choice' && <Note tone="blue" icon={Info} title="From Properties and Terms">Students pick one hall, an accommodation type and a length. Units with no type show as their level, such as Studio.</Note>}
      {/* The toggles come last, so Shown (in the item panel) follows them (2026-12-03). */}
      <div className="flex items-center gap-3">
        <span className="flex-1"><span className="block text-sm font-medium">Required</span>{lk && <span className="block text-xs text-[#737373]">Always required</span>}</span>
        {lk ? <Lock size={14} className="text-[#A3A3A3] mr-2.5" /> : <Switch checked={field.required} label="Required" onChange={(v) => set({ required: v })} />}
      </div>
      {shown}
      <div className="flex items-center gap-3">
        <span className="flex-1"><span className="block text-sm font-medium">Sensitive</span><span className="block text-xs text-[#737373]">Only Booking managers and Allocators see it</span></span>
        {lk || field.role === 'needs' ? <Lock size={14} className="text-[#A3A3A3] mr-2.5" /> : <Switch checked={field.sensitive} label="Sensitive" onChange={(v) => set({ sensitive: v })} />}
      </div>
    </>
  );
}

function TextSettings({ stepId, block }: { stepId: string; block: FormText }) {
  const { setItem } = useForm();
  return (
    <>
      <Field label="Look"><Tabs variant="segmented" value={block.style} onChange={(style) => setItem(stepId, block.id, { style })} tabs={[{ id: 'text', label: 'Plain text' }, { id: 'info', label: 'Information box' }]} /></Field>
      <Field label="Text"><Textarea rows={4} value={block.body} onChange={(e) => setItem(stepId, block.id, { body: e.target.value })} /></Field>
    </>
  );
}

/* ---------------- dialogs ---------------- */
function AddItemDialog({ step, onClose }: { step: FormStep; onClose: () => void }) {
  const { form, setStep, go } = useForm();
  const [tab, setTab] = useState<'own' | 'bank' | 'text'>('own');
  const [label, setLabel] = useState('');
  const [help, setHelp] = useState('');
  const [required, setRequired] = useState(false);
  const hasRoom = form.steps.some((s) => s.items.some((i) => i.type === 'field' && i.kind === 'room_choice'));
  const kinds = (Object.keys(KIND) as Kind[]).filter((k) => k !== 'room_choice' || !hasRoom);
  const [kind, setKind] = useState<Kind>('short_text');
  const used = new Set(form.steps.flatMap((s) => s.items.map((i) => (i.type === 'field' ? i.bank : undefined))));
  const add = (item: Item) => { setStep(step.id, { items: [...step.items, item] }); go(step.id, item.id); onClose(); toast.success(`Added to ${step.title}`); };
  const addOwn = () => {
    if (!label.trim()) return;
    add(fld(uid('f'), kind, label.trim(), { help: help.trim(), required, options: CHOICE.includes(kind) ? opts('Option 1', 'Option 2') : undefined, role: kind === 'room_choice' ? 'room_choice' : undefined }));
  };
  return (
    <Dialog open onClose={onClose} width={520} title={`Add to ${step.title}`}
      footer={tab === 'own' ? <><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!label.trim()} onClick={addOwn}>Add question</Button></> : <Button onClick={onClose}>Cancel</Button>}>
      <div className="flex flex-col gap-4">
        <Tabs variant="segmented" value={tab} onChange={setTab} tabs={[{ id: 'own', label: 'Your own question' }, { id: 'bank', label: 'Question bank' }, { id: 'text', label: 'Text' }]} />
        {/* All three panels share one grid cell, so the dialog keeps the tallest one's height and doesn't jump when the tab
            changes (2026-12-03). The hidden ones are invisible, which also takes them out of the tab order. */}
        <div className="grid [&>*]:[grid-area:1/1] items-start">
          <form className={cx('flex flex-col gap-3', tab !== 'own' && 'invisible')} aria-hidden={tab !== 'own'} onSubmit={(e) => { e.preventDefault(); addOwn(); }}>
            <Field label="Question"><Input value={label} maxLength={200} placeholder="Will you bring a car?" onChange={(e) => setLabel(e.target.value)} /></Field>
            <Field label="Kind of answer"><Select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{kinds.map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</Select></Field>
            <Field label="Help text (optional)"><Input value={help} maxLength={300} onChange={(e) => setHelp(e.target.value)} /></Field>
            <Check checked={required} onChange={setRequired} label="Required" />
            {CHOICE.includes(kind) && <p className="text-xs text-[#737373]">It starts with two options. Name them once it’s added.</p>}
          </form>
          <div className={cx('rounded-xl border border-line divide-y divide-[#F5F5F5]', tab !== 'bank' && 'invisible')} aria-hidden={tab !== 'bank'}>
            {BANK.map((q) => {
              const f = q.make();
              const has = used.has(q.key);
              return (
                <div key={q.key} className="h-14 px-4 flex items-center gap-3">
                  <span className="flex-1 min-w-0"><span className="block text-sm font-medium truncate">{f.label}</span><span className="block text-xs text-[#737373]">{KIND[f.kind]}</span></span>
                  {has ? <Pill tone="grey">In the form</Pill> : <Button size="sm" onClick={() => add(q.make())}>Add</Button>}
                </div>
              );
            })}
          </div>
          <div className={cx('grid grid-cols-2 gap-3', tab !== 'text' && 'invisible')} aria-hidden={tab !== 'text'}>
            {([['text', 'Plain text', 'Words between questions.', TextT, 'blue'], ['info', 'Information box', 'A note that stands out.', Info, 'green']] as const).map(([style, t, sub, Ico, tone]) => (
              <button key={style} type="button" onClick={() => add({ id: uid('t'), type: 'text', style, body: style === 'info' ? 'Something students should know.' : 'Replace this text.', visible: true })}
                className="rounded-xl border border-line p-4 flex flex-col items-start justify-start text-left hover:border-[#93C5FD] hover:bg-[#F5F9FF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="mb-3"><IconTile icon={Ico} tone={tone} size={36} /></span>
                <span className="block text-sm font-medium">{t}</span><span className="block text-xs text-[#737373] mt-0.5">{sub}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function AddStepDialog({ after, onClose }: { after: string; onClose: () => void }) {
  const { form, put, go } = useForm();
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState(after);
  const add = () => {
    if (!title.trim()) return;
    const s: FormStep = { id: uid('st'), title: title.trim(), visible: true, items: [] };
    const at = form.steps.findIndex((x) => x.id === place);
    const steps = [...form.steps]; steps.splice(at + 1, 0, s);
    put({ ...form, steps }); go(s.id); onClose();
  };
  return (
    <Dialog open onClose={onClose} title="Add a step" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!title.trim()} onClick={add}>Add step</Button></>}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field label="Step name"><Input value={title} maxLength={60} placeholder="Arrival" onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Place it after" hint="Check and submit stays the last step.">
          <Select value={place} onChange={(e) => setPlace(e.target.value)}>{form.steps.map((s) => <option key={s.id} value={s.id}>{s.title || 'Untitled step'}</option>)}</Select>
        </Field>
      </form>
    </Dialog>
  );
}

/* ---------------- live preview ---------------- */
export function FormPreview() {
  const { form, fsel, go } = useForm();
  const s = useSite();
  const brand = useBrand().colour;
  const r = s.corners === 'soft' ? 'rounded-lg' : 'rounded-none';
  const shown = form.steps.filter((x) => x.visible);
  const onReview = fsel.step === REVIEW;
  const step = onReview ? undefined : form.steps.find((x) => x.id === fsel.step) ?? form.steps[0];
  const idx = onReview ? shown.length : step ? shown.findIndex((x) => x.id === step.id) : -1;
  const total = shown.length + 1;
  const box = cx('h-9 px-3 border border-[#D4D4D4] bg-white text-sm text-[#A3A3A3] flex items-center gap-2', r);
  const control = (f: FormField): ReactNode => {
    switch (f.kind) {
      case 'long_text': return <div className={cx(box, 'h-20 items-start pt-2')}>{f.placeholder}</div>;
      case 'date': return <div className={box}><span className="flex-1">DD / MM / YYYY</span><CalendarBlank size={14} /></div>;
      case 'yes_no': return <div className="flex gap-4 text-sm text-[#404040]">{['Yes', 'No'].map((v) => <span key={v} className="flex items-center gap-2"><span className="size-4 rounded-full border border-[#A3A3A3]" />{v}</span>)}</div>;
      case 'choose_one': case 'choose_any':
        return <div className="flex flex-col gap-2">{(f.options ?? []).map((o) => <span key={o.id} className="flex items-center gap-2 text-sm text-[#404040]"><span className={cx('size-4 border border-[#A3A3A3]', f.kind === 'choose_one' ? 'rounded-full' : 'rounded')} />{o.label || 'Option'}</span>)}</div>;
      case 'file': return <div className={cx('h-16 border border-dashed border-[#D4D4D4] flex items-center justify-center gap-2 text-sm text-[#737373]', r)}><UploadSimple size={14} />Upload a PDF, JPEG or PNG · up to 10 MB</div>;
      case 'room_choice': return <div className="flex flex-col gap-2">{['Hall', 'Accommodation type', 'Length'].map((c) => <div key={c} className={box}><span className="w-36 shrink-0 whitespace-nowrap text-[#737373]">{c}</span><span className="flex-1 truncate">Choose one</span><span className="text-[#737373]">⌄</span></div>)}</div>;
      default:
        return f.role === 'email' ? <div className={cx(box, 'bg-[#F5F5F5] text-[#525252]')}>a.student@durham.ac.uk<span className="ml-auto text-xs text-[#737373]">From sign-in</span></div> : <div className={box}>{f.placeholder}</div>;
    }
  };
  const item = (i: Item) => {
    const sel = fsel.item === i.id;
    const wrap = (body: ReactNode, half = false) => (
      <div key={i.id} onClick={() => step && go(step.id, i.id)}
        className={cx('relative -mx-2 px-2 py-2 rounded-md cursor-pointer', half ? 'col-span-1' : 'col-span-2', sel ? 'shadow-[inset_0_0_0_1.5px_#93C5FD]' : 'hover:shadow-[inset_0_0_0_1px_#E5E5E5]')}>
        {body}
      </div>
    );
    if (i.type === 'text') return wrap(i.style === 'info'
      /* Note style: white ground, a soft blue edge all round; no icon, side stripe or tint (2026-12-03). */
      ? <div className={cx('px-3 py-2.5 text-sm leading-5 text-[#404040] bg-white border border-[#2563EB]/30 whitespace-pre-line', r)}>{i.body}</div>
      : <p className="text-sm text-[#404040] whitespace-pre-line">{i.body}</p>);
    return wrap(
      <label className="block">
        <span className="block text-sm font-medium text-[#0A0A0A]">{i.label || 'Untitled question'}{!i.required && <span className="font-normal text-[#737373]"> (optional)</span>}</span>
        {i.help && <span className="block text-xs text-[#737373] mt-0.5">{i.help}</span>}
        <span className="block mt-1.5">{control(i)}</span>
      </label>, i.width === 'half');
  };
  return (
    <SiteFrame path={onReview ? '/apply/check' : `/apply/${(step?.title || 'step').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
      {(mobile) => (
        <div className={cx('mx-auto py-8', mobile ? 'px-5' : 'px-6 max-w-[640px]')}>
          <div className="font-mono text-xs font-medium uppercase text-[#737373]">Apply · {s.cycle}</div>
          <div className="mt-3 flex gap-1">{Array.from({ length: total }, (_, k) => <span key={k} className="h-1 flex-1 rounded-full" style={{ background: k <= idx ? brand : '#E5E5E5' }} />)}</div>
          {step && !step.visible ? (
            <div className="mt-6"><Note tone="grey" icon={Info} title={`${step.title} is hidden`}>Students skip this step. Turn it on to see it here.</Note></div>
          ) : (
            <>
              <div className="mt-4 text-xs text-[#737373]">Step {idx + 1} of {total}</div>
              <h2 className={cx('font-semibold text-[#0A0A0A] mt-1', mobile ? 'text-xl' : 'text-2xl')}>{onReview ? 'Check and submit' : step?.title || 'Untitled step'}</h2>
              {onReview ? (
                <>
                  <p className="text-sm text-[#525252] mt-2 whitespace-pre-line">{form.review}</p>
                  <div className="mt-5 flex flex-col gap-3">
                    {shown.map((x) => (
                      <div key={x.id} className={cx('border border-line p-4', r)}>
                        <div className="flex items-center"><span className="flex-1 text-sm font-semibold">{x.title}</span><button type="button" onClick={() => go(x.id)} className="text-sm font-medium" style={{ color: brand }}>Change</button></div>
                        {x.items.filter((i): i is FormField => i.type === 'field' && i.visible).slice(0, 4).map((f) => (
                          <div key={f.id} className="mt-2 flex gap-3 text-sm"><span className="w-1/2 text-[#737373] truncate">{f.label}</span><span className="flex-1 text-[#A3A3A3]">Their answer</span></div>
                        ))}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className={cx('mt-5 grid gap-x-4 gap-y-2', mobile ? 'grid-cols-1 [&>*]:!col-span-1' : 'grid-cols-2')}>
                  {step?.items.filter((i) => i.visible).map(item)}
                  {step && !step.items.some((i) => i.visible) && <p className="col-span-2 py-8 text-center text-sm text-[#737373]">Nothing shown in this step yet.</p>}
                </div>
              )}
            </>
          )}
          <div className="mt-8 flex items-center gap-3">
            {idx > 0 && <span className={cx('h-9 px-4 border border-[#D4D4D4] text-sm font-medium flex items-center', r)}>Back</span>}
            <span className={cx('ml-auto h-9 px-4 text-sm font-medium text-white flex items-center', r)} style={{ background: brand }}>{onReview ? 'Submit application' : 'Continue'}</span>
          </div>
        </div>
      )}
    </SiteFrame>
  );
}
