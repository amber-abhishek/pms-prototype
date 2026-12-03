// Settings › Emails › Templates: the booking emails residents get, and the editor for one of them.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { toast } from 'sonner';
import { ArrowClockwise, ArrowCounterClockwise, ArrowDown, ArrowUp, EnvelopeSimple, Lock } from '../../components/icons';
import { Button, Confirm, Input, Pill, Select, Switch, Tabs, Textarea, cx } from '../../components/ui';
import { useWorkspace } from '../../data/workspace';
import { Header, RowMenu } from '../org/parts';
import { Section } from './Settings';

/* Each email is a subject and a stack of blocks (heading, text, button, divider). Words in {braces} are filled in
   per resident. "Ours" is the version Amber ships; an edited one can be put back. Saving replaces the live version
   straight away (no drafts); Send test and the preview use what's on screen, saved or not. */

type Block =
  | { id: string; type: 'heading'; text: string }
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'button'; text: string; to: string }
  | { id: string; type: 'divider' };
type Content = { subject: string; blocks: Block[] };
type Template = Content & { id: string; name: string; when: string; on: boolean; locked?: boolean };

const TOKENS: [string, string][] = [
  ['first_name', 'Amira'], ['term', '2027/28'], ['hall', 'Ustinov College'], ['room', 'Accessible ensuite'],
  ['price', '£198 a week'], ['deadline', 'Fri 19 Feb, 23:59'], ['reference', '11873'], ['code', '482 915'],
];
const fill = (t: string) => TOKENS.reduce((s, [k, v]) => s.split(`{${k}}`).join(v), t);
const LINKS = ['The offer', 'Their application', 'Resident portal', 'Booking site'];

let n = 0;
const bid = () => `b${Date.now().toString(36)}${(n++).toString(36)}`;
const h = (text: string): Block => ({ id: bid(), type: 'heading', text });
const p = (text: string): Block => ({ id: bid(), type: 'text', text });
const btn = (text: string, to: string): Block => ({ id: bid(), type: 'button', text, to });

/** Amber's versions. */
const OURS: Template[] = [
  { id: 'received', name: 'Application received', when: 'When a student submits', on: true, subject: 'We’ve got your application for {term}',
    blocks: [h('Thanks, {first_name}'), p('We’ve received your application for {term}. Your reference is {reference}.'), p('We’ll be in touch within four weeks.'), btn('View your application', 'Their application')] },
  { id: 'unfinished', name: 'Unfinished application', when: '3 days after a student starts but doesn’t submit', on: true, subject: 'Your {term} application isn’t finished',
    blocks: [h('You’re nearly there'), p('Hi {first_name}, your application for {term} hasn’t been submitted yet. Pick up where you left off.'), btn('Finish my application', 'Their application')] },
  { id: 'offer', name: 'Offer sent', when: 'When you send an offer', on: true, subject: 'Your room offer: {hall}',
    blocks: [h('You’ve been offered a room'), p('Hi {first_name}, we’d like to offer you a {room} at {hall} for {term}, at {price}.'), p('Accept by {deadline} or the offer lapses.'), btn('See your offer', 'The offer')] },
  { id: 'reminder', name: 'Offer reminder', when: '2 days before the offer’s deadline', on: true, subject: 'Your offer ends {deadline}',
    blocks: [p('Hi {first_name}, your offer of a {room} at {hall} ends on {deadline}.'), btn('Accept or decline', 'The offer')] },
  { id: 'extended', name: 'Offer extended', when: 'When you extend an offer', on: true, subject: 'More time to reply to your offer',
    blocks: [p('Hi {first_name}, you now have until {deadline} to reply to your offer at {hall}.'), btn('See your offer', 'The offer')] },
  { id: 'expired', name: 'Offer expired', when: 'When an offer’s deadline passes', on: true, subject: 'Your offer at {hall} has ended',
    blocks: [p('Hi {first_name}, we didn’t hear back by {deadline}, so your offer at {hall} has ended.'), p('Reply to this email if you still need a room.')] },
  { id: 'withdrawn', name: 'Offer withdrawn', when: 'When you withdraw an offer', on: true, subject: 'Your offer at {hall} was withdrawn',
    blocks: [p('Hi {first_name}, we’ve had to withdraw your offer at {hall}. We’re sorry for the trouble.'), p('Your application stays open and we’ll offer you another room if one comes up.')] },
  { id: 'booked', name: 'Booking confirmed', when: 'When a student accepts an offer', on: true, subject: 'You’re booked into {hall}',
    blocks: [h('Welcome to {hall}'), p('Hi {first_name}, your {room} for {term} is confirmed at {price}.'), { id: bid(), type: 'divider' }, p('We’ll email arrival details in August.'), btn('Open the resident portal', 'Resident portal')] },
  { id: 'rejected', name: 'Application rejected', when: 'When you reject an application', on: true, subject: 'About your {term} application',
    blocks: [p('Hi {first_name}, we can’t offer you a room for {term}.'), p('Reply to this email if you have questions.')] },
  { id: 'code', name: 'Sign-in code', when: 'When a student signs in', on: true, locked: true, subject: 'Your sign-in code: {code}',
    blocks: [p('Your code is {code}. It works for 10 minutes.'), p('If you didn’t ask for it, you can ignore this email.')] },
];
const content = (t: Content): Content => ({ subject: t.subject, blocks: t.blocks });
const same = (a: Content, b: Content) => JSON.stringify(content(a)) === JSON.stringify(content(b));
const oursOf = (id: string) => OURS.find((t) => t.id === id)!;
/** Edited = differs from ours (ids aside, so putting ours back reads as ours). */
const edited = (t: Template) => JSON.stringify({ s: t.subject, b: t.blocks.map(({ id: _, ...x }) => x) }) !== JSON.stringify({ s: oursOf(t.id).subject, b: oursOf(t.id).blocks.map(({ id: _, ...x }) => x) });

type EmailState = { templates: Template[]; save: (id: string, c: Content) => void; toggle: (id: string, on: boolean) => void; reset: (id: string) => void };
export const useEmails = create<EmailState>()(persist((set) => ({
  templates: OURS,
  save: (id, c) => set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...t, ...c } : t)) })),
  toggle: (id, on) => set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...t, on } : t)) })),
  reset: (id) => set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...t, ...content(oursOf(id)) } : t)) })),
}), { name: 'pms-emails', storage: createJSONStorage(() => sessionStorage) }));

/* ---------------- the list, on Settings › Emails ---------------- */
export function EmailTemplatesSection() {
  const { templates, toggle, reset } = useEmails();
  const nav = useNavigate();
  const [resetting, setResetting] = useState<Template | null>(null);
  return (
    <Section title="Booking emails">
      <div className="-mx-4 -my-4 divide-y divide-[#F5F5F5]">
        {templates.map((t) => (
          <div key={t.id} className="min-h-14 px-4 py-2.5 flex items-center gap-3 hover:bg-[#FAFAFA] cursor-pointer" onClick={() => nav(`/settings/emails/${t.id}`)}>
            <EnvelopeSimple size={16} className={cx('shrink-0', t.on ? 'text-[#525252]' : 'text-[#A3A3A3]')} />
            <div className="flex-1 min-w-0">
              <div className={cx('text-sm font-medium truncate', t.on ? 'text-[#0A0A0A]' : 'text-[#737373]')}>{t.name}</div>
              <div className="text-xs text-[#737373] truncate">{t.when}</div>
            </div>
            {!t.on ? <Pill tone="grey">Off</Pill> : edited(t) ? <Pill tone="blue">Edited</Pill> : null}
            <span onClick={(e) => e.stopPropagation()} className="flex items-center gap-2">
              {t.locked ? <span title="Always sent: students need it to sign in" className="w-9 flex justify-center text-[#A3A3A3]"><Lock size={14} /></span>
                : <Switch checked={t.on} label={`Send ${t.name}`} onChange={(v) => { toggle(t.id, v); toast.success(`${t.name} ${v ? 'on' : 'off'}`, { description: v ? 'Residents get it again.' : 'Residents won’t get it.' }); }} />}
              <RowMenu label={`More for ${t.name}`} items={[
                { label: 'Edit', onClick: () => nav(`/settings/emails/${t.id}`) },
                { label: 'Put ours back', disabled: !edited(t), onClick: () => setResetting(t) },
              ]} />
            </span>
          </div>
        ))}
      </div>
      <Confirm open={!!resetting} onClose={() => setResetting(null)} danger title={`Put our ${resetting?.name ?? ''} back?`}
        sub="Your version is replaced straight away and can’t be got back." confirm="Put ours back"
        onConfirm={() => { if (resetting) { reset(resetting.id); toast.success(`${resetting.name} · ours is back`); } setResetting(null); }} />
    </Section>
  );
}

/* ---------------- the editor for one email ---------------- */
const iconBtn = 'size-7 rounded-lg text-gray-600 hover:bg-[#F5F5F5] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const TYPE_LABEL: Record<Block['type'], string> = { heading: 'Heading', text: 'Text', button: 'Button', divider: 'Divider' };

export function EmailBuilder() {
  const { id = '' } = useParams();
  const t = useEmails((s) => s.templates.find((x) => x.id === id));
  const { save, reset } = useEmails();
  const [draft, setDraftRaw] = useState<Content>(() => content(t ?? OURS[0]));
  /* Undo history: a run of typing in one field is one step. */
  const [past, setPast] = useState<Content[]>([]);
  const [future, setFuture] = useState<Content[]>([]);
  const last = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const [resetting, setResetting] = useState(false);
  const focused = useRef<{ el: HTMLInputElement | HTMLTextAreaElement; apply: (v: string) => void } | null>(null);
  const dirty = !!t && !same(draft, t);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);

  const change = (next: Content, key = '') => {
    const now = Date.now();
    if (!(key && key === last.current.key && now - last.current.at < 800)) setPast((ps) => [...ps.slice(-49), draft]);
    last.current = { key, at: now };
    setFuture([]);
    setDraftRaw(next);
  };
  const undo = () => { if (!past.length) return; setFuture((f) => [draft, ...f]); setDraftRaw(past[past.length - 1]); setPast((ps) => ps.slice(0, -1)); last.current.key = ''; };
  const redo = () => { if (!future.length) return; setPast((ps) => [...ps, draft]); setDraftRaw(future[0]); setFuture((f) => f.slice(1)); last.current.key = ''; };
  /* ⌘Z / ⇧⌘Z (or Ctrl+Y) undo and redo the email; inside a text box they're the box's own. */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [contenteditable]')) return;
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      if (e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (!t) return (
    <>
      <Header icon={EnvelopeSimple} crumbs={[{ label: 'Settings' }, { label: 'Emails', to: '/settings/emails?tab=templates' }]} title="Email not found" />
      <div className="p-8 text-sm text-[#737373]">This email doesn’t exist. <Link to="/settings/emails?tab=templates" className="text-primary underline">Back to Emails</Link></div>
    </>
  );

  const setBlock = (bidv: string, patch: Partial<Block>, key?: string) => change({ ...draft, blocks: draft.blocks.map((b) => (b.id === bidv ? ({ ...b, ...patch } as Block) : b)) }, key);
  const move = (i: number, d: -1 | 1) => { const l = [...draft.blocks]; [l[i], l[i + d]] = [l[i + d], l[i]]; change({ ...draft, blocks: l }); };
  const add = (type: Block['type']) => {
    const b: Block = type === 'heading' ? h('A heading') : type === 'text' ? p('Some text.') : type === 'button' ? btn('Open', LINKS[0]) : { id: bid(), type: 'divider' };
    change({ ...draft, blocks: [...draft.blocks, b] });
  };
  /** Puts {token} where the cursor was in the last text box used; else at the end of the last text block. */
  const insert = (token: string) => {
    const f = focused.current;
    const tok = `{${token}}`;
    if (f && document.body.contains(f.el)) {
      const { el } = f; const a = el.selectionStart ?? el.value.length; const z = el.selectionEnd ?? a;
      f.apply(el.value.slice(0, a) + tok + el.value.slice(z));
      requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + tok.length, a + tok.length); });
      return;
    }
    const lastText = [...draft.blocks].reverse().find((b) => b.type === 'text');
    if (lastText && lastText.type === 'text') setBlock(lastText.id, { text: `${lastText.text} ${tok}` });
  };
  const track = (apply: (v: string) => void) => ({ onFocus: (e: { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => { focused.current = { el: e.currentTarget, apply }; } });
  const doSave = () => { save(t.id, draft); last.current.key = ''; toast.success(`${t.name} saved`, { description: 'New emails use it now.' }); };

  return (
    <>
      <Header icon={EnvelopeSimple} crumbs={[{ label: 'Settings' }, { label: 'Emails', to: '/settings/emails?tab=templates' }]} title={t.name}>
        <button type="button" aria-label="Undo" title="Undo (⌘Z)" disabled={!past.length} onClick={undo} className={iconBtn}><ArrowCounterClockwise size={16} /></button>
        <button type="button" aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!future.length} onClick={redo} className={iconBtn}><ArrowClockwise size={16} /></button>
        {edited({ ...t, ...draft }) && <Button size="sm" onClick={() => setResetting(true)}>Put ours back</Button>}
        <Button size="sm" onClick={() => toast.success('Test sent to arjun.mehta@durham.ac.uk', { description: dirty ? 'With your unsaved changes.' : undefined })}>Send test</Button>
        <Button size="sm" variant="primary" disabled={!dirty || !draft.subject.trim()} onClick={doSave}>Save</Button>
      </Header>
      <div className="flex-1 min-h-0 flex">
        <aside className="w-[400px] shrink-0 border-r border-line overflow-y-auto p-4 flex flex-col gap-4">
          <div className="text-xs text-[#737373]">{t.when}{!t.on && ' · switched off, residents don’t get it'}</div>
          <label className="block">
            <span className="block text-sm font-medium mb-1.5">Subject</span>
            <Input value={draft.subject} maxLength={120} {...track((v) => change({ ...draft, subject: v }, 'subject'))} onChange={(e) => change({ ...draft, subject: e.target.value }, 'subject')} />
          </label>
          <div className="flex flex-col gap-2">
            <div className="text-sm font-medium">Body</div>
            {draft.blocks.map((b, i) => (
              <div key={b.id} className="rounded-lg border border-line bg-white">
                <div className="flex items-center gap-1 pl-3 pr-1.5 h-9 border-b border-[#F5F5F5] last:border-b-0">
                  <span className="flex-1 font-mono text-xs font-medium uppercase text-[#737373]">{TYPE_LABEL[b.type]}</span>
                  <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}><ArrowUp size={14} /></button>
                  <button type="button" aria-label="Move down" disabled={i === draft.blocks.length - 1} onClick={() => move(i, 1)} className={iconBtn}><ArrowDown size={14} /></button>
                  <button type="button" aria-label={`Remove ${TYPE_LABEL[b.type].toLowerCase()}`} onClick={() => change({ ...draft, blocks: draft.blocks.filter((x) => x.id !== b.id) })} className={cx(iconBtn, 'text-[#C11F14] text-base')}>×</button>
                </div>
                {b.type !== 'divider' && (
                  <div className="p-3 flex flex-col gap-2">
                    {b.type === 'text'
                      ? <Textarea rows={3} aria-label="Text" value={b.text} {...track((v) => setBlock(b.id, { text: v }, b.id))} onChange={(e) => setBlock(b.id, { text: e.target.value }, b.id)} />
                      : <Input aria-label={b.type === 'button' ? 'Button text' : 'Heading'} value={b.text} {...track((v) => setBlock(b.id, { text: v }, b.id))} onChange={(e) => setBlock(b.id, { text: e.target.value }, b.id)} />}
                    {b.type === 'button' && <Select aria-label="Button goes to" value={b.to} onChange={(e) => setBlock(b.id, { to: e.target.value })}>{LINKS.map((l) => <option key={l}>{l}</option>)}</Select>}
                  </div>
                )}
              </div>
            ))}
            {!draft.blocks.length && <p className="text-sm text-[#737373]">The email is empty.</p>}
            <div className="flex flex-wrap gap-2">
              {(['heading', 'text', 'button', 'divider'] as const).map((k) => <Button key={k} size="sm" onClick={() => add(k)}>Add {TYPE_LABEL[k].toLowerCase()}</Button>)}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium">Fill-ins</div>
            <p className="text-xs text-[#737373] mt-0.5 mb-2">Click one to put it where your cursor is. Each resident gets their own.</p>
            <div className="flex flex-wrap gap-1.5">
              {TOKENS.map(([k]) => (
                <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(k)}
                  className="h-6 px-2 rounded-md bg-[#F5F5F5] hover:bg-[#EBEBEB] font-mono text-xs text-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{`{${k}}`}</button>
              ))}
            </div>
          </div>
        </aside>
        <EmailPreview c={draft} />
      </div>
      <Confirm open={resetting} onClose={() => setResetting(false)} danger title={`Put our ${t.name} back?`}
        sub="Your version is replaced straight away and can’t be got back." confirm="Put ours back"
        onConfirm={() => { reset(t.id); const o = content(oursOf(t.id)); change(o); setResetting(false); toast.success(`${t.name} · ours is back`); }} />
      <Confirm open={blocker.state === 'blocked'} onClose={() => blocker.reset?.()} danger title="Leave without saving?"
        sub="Your changes to this email will be lost." cancel="Keep editing" confirm="Leave" onConfirm={() => blocker.proceed?.()} />
    </>
  );
}

function EmailPreview({ c }: { c: Content }) {
  const { branding, general } = useWorkspace();
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const col = branding.colour;
  const block = (b: Block): ReactNode => {
    switch (b.type) {
      case 'heading': return <h3 key={b.id} className="text-lg font-semibold text-[#0A0A0A] mt-1">{fill(b.text)}</h3>;
      case 'text': return <p key={b.id} className="text-sm leading-6 text-[#404040] whitespace-pre-line">{fill(b.text)}</p>;
      case 'button': return <span key={b.id} className="self-start inline-flex h-9 px-4 rounded-md text-sm font-medium text-white items-center" style={{ background: col }}>{fill(b.text)}</span>;
      default: return <hr key={b.id} className="border-[#E5E5E5]" />;
    }
  };
  return (
    <div className="flex-1 min-w-0 bg-[#FAFAFA] overflow-y-auto p-5 flex flex-col gap-3">
      <div className="flex items-center">
        <Tabs variant="segmented" value={device} onChange={setDevice} tabs={[{ id: 'desktop', label: 'Desktop' }, { id: 'mobile', label: 'Mobile' }]} />
        <span className="ml-auto text-xs text-[#737373]">Preview · with sample details</span>
      </div>
      <div className={cx('shrink-0 mx-auto w-full rounded-xl border border-line bg-white shadow-card overflow-hidden', device === 'mobile' ? 'max-w-[390px]' : 'max-w-[680px]')}>
        <div className="px-5 py-3.5 border-b border-line text-sm">
          <div className="flex gap-2"><span className="w-14 shrink-0 text-[#737373]">From</span><span className="truncate">{branding.sender || general.name} <span className="text-[#737373]">&lt;{branding.replyTo}&gt;</span></span></div>
          <div className="flex gap-2 mt-1"><span className="w-14 shrink-0 text-[#737373]">Subject</span><span className="font-medium truncate">{fill(c.subject) || 'No subject'}</span></div>
        </div>
        <div className="p-6 bg-[#F5F5F5]">
          <div className="mx-auto max-w-[560px] rounded-lg bg-white border border-line overflow-hidden">
            <div className="h-12 px-5 flex items-center gap-2.5" style={{ background: col }}>
              <span className="size-6 rounded text-xs font-semibold flex items-center justify-center" style={{ color: col, background: '#fff' }}>D</span>
              <span className="text-sm font-semibold text-white">{branding.sender || general.name}</span>
            </div>
            <div className="p-6 flex flex-col gap-4">{c.blocks.map(block)}{!c.blocks.length && <p className="text-sm text-[#A3A3A3]">Nothing in the email yet.</p>}</div>
            <div className="px-6 py-4 border-t border-[#F5F5F5] text-xs leading-5 text-[#737373] whitespace-pre-line">{branding.footer}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
