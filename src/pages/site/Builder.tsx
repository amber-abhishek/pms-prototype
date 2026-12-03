import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { toast } from 'sonner';
import {
  ArrowDown, ArrowUp, Buildings, CalendarBlank, ChatCircleText, Copy, CurrencyGbp, DeviceMobile, DotsSixVertical, EnvelopeSimple, Eye, FileText, Globe,
  Image, Info, Megaphone, Monitor, Plus, TextT, UploadSimple, Warning, Wheelchair, type Icon,
} from '../../components/icons';
import { SharedBrand, useBrand } from '../../components/SharedBrand';
import { useNavigate } from 'react-router-dom';
import { Button, Check, Confirm, Dialog, Field, Input, Note, IconTile, PageHeader, PIN, type Tone, Select, Switch, Tabs, Textarea, cx, Pill } from '../../components/ui';
import { FORM_SEED, TERM_FIELD, FormEditor, FormPreview, formChanges, formProblems, type AppForm } from './Form';

/* On-campus booking site builder (Figma 2063:2). The Site panel rows pick the editor (Pages, Theme, Settings);
   the left column edits, the right column is a live preview of the site. Changes count up as "unpublished"
   until Publish. Halls, prices and availability come from Inventory and Cycles, so nothing here is copied. */

/* Built-in sections are fixed (hide, don't delete); added ones (Text, Image and text, Button banner) come from the
   section library and can be removed. */
type Kind = 'doc' | 'term' | 'hall' | 'hero' | 'halls' | 'prices' | 'apply' | 'faqs' | 'access' | 'contact' | 'text' | 'media' | 'cta';
type SecId = string;
type Section = { id: SecId; kind: Kind; label: string; on: boolean; heading?: string; body?: string; photo?: string; button?: string; link?: string };
const SEC_ICON: Record<Kind, Icon> = { doc: FileText, term: CalendarBlank, hall: Buildings, hero: Image, halls: Buildings, prices: CurrencyGbp, apply: FileText, faqs: ChatCircleText, access: Wheelchair, contact: EnvelopeSimple, text: TextT, media: Image, cta: Megaphone };
const CUSTOM: Kind[] = ['text', 'media', 'cta'];
type Faq = { id: string; q: string; a: string };
/** The site's other pages. They're fixed, made by the system, never added or deleted by staff (2026-12-03):
 *  the term page (one per open term), one hall page layout every hall uses, and the legal pages from templates.
 *  Each page's sections can be shown, hidden and reordered. Home's sections are `sections`. */
export type SitePage = { id: string; kind: 'term' | 'hall' | 'legal'; title: string; slug: string; sections: Section[] };
/** The page open in Pages: 'home' or a page's id. */
export const HOME = 'home';
const PHOTOS = ['/properties/p10.jpg', '/units/bed2.jpg', '/units/kitchen1.jpg', '/properties/p1.jpg'];
const LINKS = ['Apply now', 'Prices & terms', 'FAQs', 'Contact'];
/** The section library: what Add section offers. */
const LIBRARY: { kind: Kind; label: string; sub: string; tone: Tone; make: () => Partial<Section> }[] = [
  { kind: 'text', label: 'Text', sub: 'A heading and a paragraph', tone: 'blue', make: () => ({ heading: 'A new heading', body: 'Say something residents should know.' }) },
  { kind: 'media', label: 'Image and text', sub: 'A photo beside a heading and paragraph', tone: 'purple', make: () => ({ heading: 'Life at Durham', body: 'Every college has its own bar, gym and study spaces.', photo: PHOTOS[0] }) },
  { kind: 'cta', label: 'Button banner', sub: 'A heading with one button', tone: 'orange', make: () => ({ heading: 'Questions about living in college?', button: 'Get in touch', link: 'Contact' }) },
];

type Content = {
  sections: Section[];
  /** The site's other pages, in menu order. */
  pages: SitePage[];
  headline: string;
  intro: string;
  hallsMode: 'all' | 'pick'; picked: string[];
  live: boolean; prices: boolean; floor: boolean;
  corners: 'soft' | 'square'; font: string;
  name: string; seo: boolean; password: boolean; pw: string; cycle: string;
  faqs: Faq[]; pricesText: string; accessText: string; email: string; phone: string;
  /** The application form (Booking site › Form). */
  form: AppForm;
};
type SiteState = Content & {
  sel: SecId;
  /** The page open in Pages (Home or another). */
  page: string;
  /** The hall the hall page previews. */
  hallPrev: string;
  /** The form step (or 'review') and the question open in Booking site › Form. */
  fsel: { step: string; item: string | null };
  /** What residents see now. "Unpublished changes" is what differs from it. */
  published: Content;
  set: (p: Partial<Content & { sel: SecId; page: string; hallPrev: string; fsel: SiteState['fsel'] }>) => void;
  publish: () => void;
  /** Every publish, newest first. The first one is what's live. */
  history: Version[];
  /** Copies a past version into the draft. It goes live only when published. */
  restore: (id: string) => void;
};
export type Area = 'Pages' | 'Form' | 'Theme' | 'Settings';
export type Note = { area: Area; text: string };
/** One publish: its number, when and by whom, what it changed (one line each) and the site as it went live. */
export type Version = { id: string; no: number; at: string; by: string; areas: Area[]; changes: number; notes: Note[]; content: Content };


/* What each hall lets, as groups of BSUs: a BSU type where staff set one, otherwise just the name of the unit's level.
   So untyped studios all show as one choice, "Studio", never as the units' own names (LMS AC-4.5). */
type Bsu = { level: string; type?: string; count: number };
/* Prices show as CMS sets them (doc 80): a monthly hall shows £/month and months, not a weekly figure (2026-12-03). */
const HALLS: { name: string; from: number; per: 'wk' | 'month'; lengths: string; left: number; bsus: Bsu[] }[] = [
  { name: 'Collingwood College', from: 168, per: 'wk', lengths: '44 or 51 weeks', left: 41, bsus: [
    { level: 'Room', type: 'Ensuite single', count: 300 }, { level: 'Room', type: 'Standard single', count: 100 },
    { level: 'Studio', count: 8 }, { level: 'Studio', count: 4 },
  ] },
  { name: 'Ustinov College', from: 198, per: 'wk', lengths: '44 or 51 weeks', left: 23, bsus: [
    { level: 'Room', type: 'Ensuite single', count: 420 }, { level: 'Bed', type: 'Twin (per bed)', count: 60 }, { level: 'Studio', count: 36 },
  ] },
  { name: 'Hild Bede', from: 730, per: 'month', lengths: '10 or 12 months', left: 12, bsus: [
    { level: 'Room', type: 'Standard single', count: 280 }, { level: 'Room', type: 'Townhouse room', count: 40 }, { level: 'Studio', count: 6 },
  ] },
];
/** The accommodation types a student can choose in a hall: one per BSU type, and one per level for untyped BSUs. */
export const choicesOf = (h: { bsus: Bsu[] }) => [...new Set(h.bsus.map((b) => b.type ?? b.level))];

/* Each cycle's line on the Apply now banner: next year's opens on a date, this year's is already open. */
const CYCLES: Record<string, string> = { '2027/28': 'open 1 February 2027', '2026/27': 'are open now' };
const labelOf = (x: Section, cycle: string) => (x.kind === 'apply' ? `Apply now · ${cycle}` : x.label);

const LEGAL = [
  { id: 'privacy', title: 'Privacy', heading: 'Privacy notice', parts: [
    ['What we collect', 'Your name, contact details, student ID and the answers you give when you apply. If you tell us about a disability or medical need, only the accommodation team sees it.'],
    ['How we use it', 'To find you a room, send your offer and lease, and look after you while you live with us. We don’t sell it or use it for marketing.'],
    ['How long we keep it', 'Applications that don’t become a booking are deleted when the term’s applications close. Bookings are kept for six years, as the law requires.'],
    ['Your rights', 'You can ask for a copy of your data, ask us to correct it, or ask us to delete it. Email us and we’ll reply within a month.'],
  ] },
  { id: 'terms', title: 'Terms', heading: 'Terms of use', parts: [
    ['Applying', 'Everything you tell us must be true. One application per term: applying again replaces the first.'],
    ['Offers', 'An offer is not a booking. It becomes one when you accept it before the reply-by date shown on the offer.'],
    ['Rent and deposit', 'Rent and the deposit are the amounts on your offer. They don’t change after you accept.'],
    ['Cancelling', 'To cancel after you accept, contact the accommodation office. The lease says what you may still owe.'],
  ] },
  { id: 'cookies', title: 'Cookies', heading: 'Cookies', parts: [
    ['Cookies we use', 'Only the ones the site needs to work, such as keeping you signed in and remembering your application as you fill it in.'],
    ['No tracking', 'We don’t use advertising or tracking cookies, so there’s nothing to accept or turn off.'],
  ] },
] as const;

const draft: Content = {
  sections: [
    { id: 'hero', kind: 'hero', label: 'Hero & intro', on: true },
    { id: 'halls', kind: 'halls', label: 'Properties & accommodation types', on: true },
    { id: 'prices', kind: 'prices', label: 'Prices & terms', on: true },
    { id: 'apply', kind: 'apply', label: 'Apply now', on: true },
    { id: 'faqs', kind: 'faqs', label: 'FAQs', on: true },
    { id: 'access', kind: 'access', label: 'Accessibility & support', on: false },
    { id: 'contact', kind: 'contact', label: 'Contact', on: true },
  ],
  pages: [
    { id: 'pg_term', kind: 'term', title: 'Term page', slug: '/apply', sections: [
      { id: 't_term', kind: 'term', label: 'Term details', on: true },
      { id: 't_halls', kind: 'halls', label: 'Properties & accommodation types', on: true },
      { id: 't_prices', kind: 'prices', label: 'Prices & terms', on: true },
      { id: 't_faqs', kind: 'faqs', label: 'FAQs', on: true },
    ] },
    { id: 'pg_hall', kind: 'hall', title: 'Hall page', slug: '/halls', sections: [
      { id: 'h_hall', kind: 'hall', label: 'Hall details', on: true },
      { id: 'h_access', kind: 'access', label: 'Accessibility & support', on: true },
      { id: 'h_contact', kind: 'contact', label: 'Contact', on: true },
    ] },
    /* Legal pages from Amber's templates: a title block, then short titled sections staff can edit (2026-12-03). */
    ...LEGAL.map(({ id, title, heading, parts }) => ({
      id: `pg_${id}`, kind: 'legal' as const, title, slug: `/${id}`,
      sections: [
        { id: `l_${id}`, kind: 'doc' as Kind, label: 'Page title', on: true, heading },
        ...parts.map(([h, body], i) => ({ id: `l_${id}_${i}`, kind: 'text' as Kind, label: h, on: true, heading: h, body })),
      ],
    })),
  ],
  headline: 'Find your home at Durham',
  intro: 'Applications for 2027/28 open 1 February. Pick a college and the accommodation type you want.',
  hallsMode: 'all', picked: HALLS.map((h) => h.name), live: true, prices: true, floor: false,
  corners: 'soft', font: 'Geist',
  name: 'Durham Accommodation', seo: true, password: false, pw: '', cycle: '2027/28',
  faqs: [
    { id: 'q1', q: 'When will I hear back?', a: 'Within four weeks of applying. Offers go out in the order applications arrive.' },
    { id: 'q2', q: 'Can I live with friends?', a: 'Yes. Name each other on your applications and we’ll try to place you in the same flat.' },
    { id: 'q3', q: 'Is there parking?', a: 'Only for residents with a blue badge. Ask us when you apply.' },
  ],
  pricesText: '44-week and 51-week contracts. Bills included. £250 deposit, refunded at the end of your stay.',
  accessText: 'Adapted rooms in every college. Tell us what you need when you apply.',
  email: 'accommodation@durham.ac.uk', phone: '0191 334 2000',
  form: FORM_SEED,
};
const KEYS = Object.keys(draft) as (keyof Content)[];
const AREA: Record<keyof Content, Area> = {
  sections: 'Pages', headline: 'Pages', intro: 'Pages', hallsMode: 'Pages', picked: 'Pages', live: 'Pages', prices: 'Pages', floor: 'Pages',
  pages: 'Pages', faqs: 'Pages', pricesText: 'Pages', accessText: 'Pages', email: 'Pages', phone: 'Pages',
  corners: 'Theme', font: 'Theme', name: 'Settings', seo: 'Settings', password: 'Settings', pw: 'Settings', cycle: 'Settings', form: 'Form',
};
/** The parts of the builder a publish touched, in sidebar order. */
const areasOf = (a: Content, b: Content): Area[] => {
  const hit = new Set(KEYS.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => AREA[k]));
  return (['Pages', 'Form', 'Theme', 'Settings'] as Area[]).filter((x) => hit.has(x));
};
/** One plain line per thing a publish changed, for the history table and sheet. */
const onOff = (v: boolean) => (v ? 'on' : 'off');
export function describe(next: Content, prev: Content): Note[] {
  const out: Note[] = [];
  const add = (area: Area, text: string) => { if (!out.some((n) => n.text === text)) out.push({ area, text }); };
  const ne = (k: keyof Content) => JSON.stringify(next[k]) !== JSON.stringify(prev[k]);
  const ids = [...new Set([...prev.sections, ...next.sections].map((x) => x.id))];
  for (const id of ids) {
    const a = next.sections.find((x) => x.id === id), b = prev.sections.find((x) => x.id === id);
    if (a && !b) add('Pages', `Added ${a.heading || a.label}`);
    else if (!a && b) add('Pages', `Removed ${b.heading || b.label}`);
    else if (a && b && a.on !== b.on) add('Pages', `${a.on ? 'Showed' : 'Hid'} ${a.label}`);
    else if (JSON.stringify(a) !== JSON.stringify(b)) add('Pages', `Edited ${a!.heading || a!.label}`);
  }
  const order = (l: Section[], o: Section[]) => l.map((x) => x.id).filter((id) => o.some((y) => y.id === id)).join();
  if (order(next.sections, prev.sections) !== order(prev.sections, next.sections)) add('Pages', 'Reordered sections');
  for (const id of new Set([...prev.pages, ...next.pages].map((x) => x.id))) {
    const a = next.pages.find((x) => x.id === id), b = prev.pages.find((x) => x.id === id);
    if (a && !b) add('Pages', `Added the ${a.title} page`);
    else if (!a && b) add('Pages', `Deleted the ${b.title} page`);
    else if (a && b && a.title !== b.title) add('Pages', `Renamed ${b.title} to ${a.title}`);
    else if (JSON.stringify(a) !== JSON.stringify(b)) add('Pages', `Edited the ${a!.title} page`);
  }
  if (ne('headline')) add('Pages', 'Changed the headline');
  if (ne('intro')) add('Pages', 'Changed the intro');
  if (ne('hallsMode') || ne('picked')) add('Pages', 'Changed which properties show');
  if (ne('live')) add('Pages', `Turned live availability ${onOff(next.live)}`);
  if (ne('prices')) add('Pages', `Turned prices from term ${onOff(next.prices)}`);
  if (ne('floor')) add('Pages', `Turned floor plans ${onOff(next.floor)}`);
  if (ne('faqs')) add('Pages', 'Edited FAQs');
  if (ne('pricesText')) add('Pages', 'Edited Prices & terms');
  if (ne('accessText')) add('Pages', 'Edited Accessibility & support');
  if (ne('email') || ne('phone')) add('Pages', 'Changed contact details');
  if (ne('form')) { const n = formChanges(next.form, prev.form); add('Form', `Changed the application form (${n} ${n === 1 ? 'change' : 'changes'})`); }
  if (ne('corners')) add('Theme', `Corners set to ${next.corners}`);
  if (ne('font')) add('Theme', `Font set to ${next.font}`);
  if (ne('name')) add('Settings', `Renamed the site ${next.name}`);
  if (ne('seo')) add('Settings', `Turned search indexing ${onOff(next.seo)}`);
  if (ne('password') || ne('pw')) add('Settings', next.password ? 'Changed password protection' : 'Turned password protection off');
  if (ne('cycle')) add('Settings', `Term set to ${next.cycle}`);
  const rank: Area[] = ['Pages', 'Form', 'Theme', 'Settings'];
  return out.sort((a, b) => rank.indexOf(a.area) - rank.indexOf(b.area));
}
const stamp = () => new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(' at', ',');
/** The sections of a page, and the patch that replaces them. */
export const secsOf = (s: Content, page: string) => (page === HOME ? s.sections : s.pages.find((p) => p.id === page)?.sections ?? s.sections);
const withSecs = (s: Content, page: string, list: Section[]): Partial<Content> =>
  page === HOME || !s.pages.some((p) => p.id === page) ? { sections: list } : { pages: s.pages.map((p) => (p.id === page ? { ...p, sections: list } : p)) };
const slugOf = (t: string) => `/${t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
/** A page's name in the picker: the term page carries the open term's name. */
export const pageTitle = (p: SitePage, cycle: string) => (p.kind === 'term' ? `Term page · ${cycle}` : p.title);
/** Its address in the preview: the term's own, or the hall being previewed. */
const pathOf = (p: SitePage | undefined, cycle: string, hall: string) =>
  !p ? '' : p.kind === 'term' ? `/apply/${cycle.replace('/', '-')}` : p.kind === 'hall' ? `/halls${slugOf(hall.replace(/ College$/, ''))}` : p.slug;
const pick = (s: Content): Content => Object.fromEntries(KEYS.map((k) => [k, s[k]])) as Content;

/** How many things differ from the live site: each setting once, each section shown or hidden once, the order once. */
export function changeCount(s: Content, live: Content) {
  let n = 0;
  for (const k of KEYS) {
    if (k === 'sections' || k === 'form' || k === 'pages') continue;
    if (JSON.stringify(s[k]) !== JSON.stringify(live[k])) n += 1;
  }
  /* Each section added, removed, shown, hidden or edited once; the order once. */
  const ids = new Set([...s.sections, ...live.sections].map((x) => x.id));
  for (const id of ids) if (JSON.stringify(s.sections.find((x) => x.id === id)) !== JSON.stringify(live.sections.find((x) => x.id === id))) n += 1;
  const common = (a: Section[], b: Section[]) => a.map((x) => x.id).filter((id) => b.some((y) => y.id === id)).join();
  if (common(s.sections, live.sections) !== common(live.sections, s.sections)) n += 1;
  /* Each other page added, removed or changed once; their order once. */
  for (const id of new Set([...s.pages, ...live.pages].map((x) => x.id))) if (JSON.stringify(s.pages.find((x) => x.id === id)) !== JSON.stringify(live.pages.find((x) => x.id === id))) n += 1;
  if (common(s.pages as never, live.pages as never) !== common(live.pages as never, s.pages as never)) n += 1;
  return n + formChanges(s.form, live.form);
}

/** Why the site can't go live as it stands. */
export function publishProblems(s: Content) {
  const on = (id: SecId) => s.sections.some((x) => x.id === id && x.on);
  return [
    !s.sections.some((x) => x.on) && 'Turn on at least one section',
    s.sections.some((x) => x.on) && !on('apply') && 'Turn on Apply now: it’s how residents apply',
    on('hero') && !s.headline.trim() && 'Add a headline',
    on('halls') && s.hallsMode === 'pick' && !s.picked.length && 'Pick at least one property',
    s.password && s.pw.trim().length < 8 && 'Set a password of 8 characters or more',
    on('faqs') && s.faqs.some((f) => !f.q.trim() || !f.a.trim()) && 'Give every FAQ a question and an answer',
    [...s.sections, ...s.pages.flatMap((p) => p.sections)].some((x) => x.on && CUSTOM.includes(x.kind) && !x.heading?.trim()) && 'Give every added section a heading',
    s.pages.some((p) => !p.title.trim()) && 'Give every page a title',
    ...formProblems(s.form),
  ].filter(Boolean) as string[];
}

/* Dummy publishes: the live site, and three before it. */
const LIVE: Content = { ...draft, headline: 'Find your place at Durham', cycle: '2026/27', sections: draft.sections.map((x) => (x.id === 'access' ? { ...x, on: true } : x)) };
const V = (no: number, at: string, by: string, notes: [Area, string][], content: Content): Version => {
  const n = notes.map(([area, text]) => ({ area, text }));
  return { id: `v${no}`, no, at, by, notes: n, changes: n.length, areas: (['Pages', 'Form', 'Theme', 'Settings'] as Area[]).filter((x) => n.some((y) => y.area === x)), content };
};
const OLD = { ...LIVE, sections: draft.sections };
const SEED_HISTORY: Version[] = [
  V(7, '28 Nov 2026, 16:05', 'Priya Shah', [['Pages', 'Changed the headline'], ['Pages', 'Showed Accessibility & support']], LIVE),
  V(6, '14 Nov 2026, 10:32', 'Arjun Mehta', [['Form', 'Changed the application form (2 changes)'], ['Settings', 'Term set to 2026/27'], ['Settings', 'Turned search indexing on']], OLD),
  V(5, '6 Nov 2026, 15:48', 'Tom Harding', [['Pages', 'Edited FAQs'], ['Pages', 'Changed contact details']], { ...OLD, seo: false }),
  V(4, '2 Oct 2026, 09:15', 'Priya Shah', [['Theme', 'Corners set to soft']], { ...OLD, seo: false }),
  V(3, '18 Sep 2026, 12:02', 'Arjun Mehta', [['Pages', 'Edited Prices & terms'], ['Pages', 'Reordered sections'], ['Theme', 'Font set to Geist']], { ...OLD, seo: false, corners: 'square' }),
  V(2, '8 Sep 2026, 17:40', 'Priya Shah', [['Settings', 'Turned password protection off'], ['Pages', 'Changed the intro']], { ...OLD, seo: false, corners: 'square', font: 'Inter' }),
  V(1, '1 Sep 2026, 11:00', 'Arjun Mehta', [], { ...OLD, seo: false, corners: 'square', font: 'Inter', headline: 'Live in college at Durham' }),
];

export const useSite = create<SiteState>()(persist((setS) => ({
  ...draft,
  sel: 'halls',
  page: HOME,
  hallPrev: 'Collingwood College',
  fsel: { step: FORM_SEED.steps[0].id, item: null },
  /* The live site differs from this draft in three ways, so the page opens on "3 unpublished changes". */
  published: LIVE,
  history: SEED_HISTORY,
  set: (p) => setS(p),
  publish: () => setS((s) => {
    const next = pick(s);
    const notes = describe(next, s.published);
    const v: Version = { id: `v${Date.now().toString(36)}`, no: (s.history[0]?.no ?? 0) + 1, at: stamp(), by: 'Arjun Mehta', areas: areasOf(next, s.published), changes: changeCount(next, s.published), notes, content: next };
    return { published: next, history: [v, ...s.history] };
  }),
  restore: (id) => setS((s) => {
    const v = s.history.find((x) => x.id === id);
    return v ? { ...v.content, page: HOME, sel: v.content.sections[0]?.id ?? 'hero', fsel: { step: v.content.form.steps[0]?.id ?? 'review', item: null } } : {};
  }),
}), {
  name: 'pms-site', storage: createJSONStorage(() => sessionStorage),
  /* A tab saved before the form existed (2026-12-02) gets the seed form, live and draft alike. */
  merge: (saved, cur) => {
    const m = { ...cur, ...(saved as Partial<SiteState>) };
    /* Sections saved before they had a kind (2026-12-02) take their id as it. */
    const kinded = (l: Section[]) => l.map((x) => ({ ...x, kind: x.kind ?? (x.id as Kind) }));
    const published = { ...cur.published, ...m.published };
    /* Forms saved before "Course and term" led (2026-12-02): that step moves first and gains the term question. */
    const courseFirst = (f: AppForm): AppForm => {
      const c = f.steps.find((x) => x.id === 'st_course');
      if (!c) return f;
      const has = c.items.some((i) => i.id === TERM_FIELD.id);
      /* The term question is locked and its step always shown. */
      const items = has ? c.items.map((i) => (i.id === TERM_FIELD.id && i.type === 'field' ? { ...i, role: TERM_FIELD.role, required: true, visible: true } : i)) : [TERM_FIELD, ...c.items];
      const step = { ...c, visible: true, title: c.title === 'Your course' ? 'Course and term' : c.title, items };
      return { ...f, steps: [step, ...f.steps.filter((x) => x !== c)] };
    };
    /* Copy saved while students picked up to three (until 2026-12-03) moves to one choice, unless staff reworded it. */
    const oneChoice = (f: AppForm): AppForm => ({ ...f, steps: f.steps.map((st) => ({ ...st, items: st.items.map((i) =>
      i.id === 't_rooms' && i.type === 'text' && i.body.startsWith('Pick up to three') ? { ...i, body: 'Pick one hall, accommodation type and length. We’ll offer you a room that matches if one is free.' }
        : i.id === 'f_room' && i.type === 'field' && i.label === 'Which rooms would you like?' ? { ...i, label: 'Which room would you like?' } : i) })) });
    const intro = (x: string) => (x === 'Applications for 2027/28 open 1 February. Pick up to three colleges and the room type you want.'
      || x === 'Applications for 2027/28 open 1 February. Pick a college and the room type you want.' ? cur.intro : x);
    /* Students read "accommodation type", not "room type" (doc 81), and the room step is "Your room" (doc 83), shown always (2026-12-03). */
    const wording = (f: AppForm): AppForm => ({ ...f, steps: f.steps.map((st) => ({
      ...st,
      title: st.id === 'st_rooms' && st.title === 'Room preferences' ? 'Your room' : st.title,
      visible: st.items.some((i) => i.type === 'field' && (i.role === 'needs' || i.role === 'room_choice')) ? true : st.visible,
      items: st.items.map((i) => (i.id === 't_rooms' && i.type === 'text' && i.body === 'Pick one hall, room type and length. We’ll offer you a room that matches if one is free.'
        ? { ...i, body: 'Pick one hall, accommodation type and length. We’ll offer you a room that matches if one is free.' } : i)),
    })) });
    const relabel = (l: Section[]) => l.map((x) => (x.label === 'Properties & room types' ? { ...x, label: 'Properties & accommodation types' } : x));
    const form = wording(oneChoice(courseFirst(m.form ?? cur.form)));
    /* Sessions saved before the site had more than one page (2026-12-03) get the seed's other pages. */
    /* …and those saved with the free-form pages (Properties, Prices, FAQs, until 2026-12-03) get the fixed ones. */
    const fixed = (l?: SitePage[]) => (l?.length && l.every((x) => x.kind) && !l.some((x) => x.kind === 'legal' && x.sections.length === 1) ? l : cur.pages);
    const pages = fixed(m.pages).map((pg) => ({ ...pg, sections: relabel(pg.sections) }));
    return { ...m, pages, page: m.page === HOME || pages.some((x) => x.id === m.page) ? m.page : HOME, intro: intro(m.intro), history: m.history?.every((v) => v.notes && v.content.pages?.every((x) => x.kind)) ? m.history : cur.history, sections: relabel(kinded(m.sections)), form, fsel: m.form ? (m.fsel ?? cur.fsel) : { step: form.steps[0].id, item: null }, published: { ...published, pages: fixed(published.pages), intro: intro(published.intro), sections: relabel(kinded(published.sections)), form: oneChoice(courseFirst(published.form ?? cur.form)) } };
  },
}));

type SiteTab = 'pages' | 'form' | 'theme' | 'settings';
const SITE_TABS: { id: SiteTab; label: string; path: string }[] = [
  { id: 'pages', label: 'Pages', path: '/site' }, { id: 'theme', label: 'Theme', path: '/site/theme' }, { id: 'settings', label: 'Settings', path: '/site/settings' },
];

export function SiteBuilder({ tab }: { tab: 'pages' | 'form' | 'theme' | 'settings' }) {
  const s = useSite();
  const changes = changeCount(s, s.published);
  const busy = useRef(false);
  const publish = () => {
    if (busy.current) return;
    const issues = publishProblems(s);
    if (issues.length) { toast.error('Not published', { description: `${issues.join('. ')}.` }); return; }
    busy.current = true; setTimeout(() => { busy.current = false; }, 500);
    s.publish(); toast.success('Site published', { description: 'accommodation.durham.ac.uk is up to date.' });
  };
  const nav = useNavigate();
  return (
    <>
      <PageHeader icon={Monitor} crumbs={['Booking site']} title={tab === 'form' ? 'Form' : 'Site editor'}>
        {changes > 0 && <Pill tone="amber">{changes} unpublished {changes === 1 ? 'change' : 'changes'}</Pill>}
        <Button icon={Eye} onClick={() => toast('Preview opens in a new tab in the real product')}>Preview</Button>
        <Button variant="primary" icon={UploadSimple} disabled={!changes}
          onClick={publish}>Publish changes</Button>
      </PageHeader>
      {/* The site's parts are folder tabs on the grey band (Connect 2.0 3095:27399); Form is its own sidebar row (2026-12-03). */}
      {tab !== 'form' && <div {...PIN} className="shrink-0 flex items-end">
        <Tabs value={tab} onChange={(t) => nav(SITE_TABS.find((x) => x.id === t)!.path)} tabs={SITE_TABS} />
      </div>}
      <div className="flex-1 min-h-0 flex bg-white">
        {/* One editor width on every tab, Form's 380px (2026-12-03). */}
        <aside className="shrink-0 w-[380px] border-r border-line overflow-y-auto">
          {tab === 'pages' && <SectionsEditor />}
          {tab === 'form' && <FormEditor />}
          {tab === 'theme' && <ThemeEditor />}
          {tab === 'settings' && <SettingsEditor />}
        </aside>
        {tab === 'form' ? <FormPreview /> : <Preview />}
      </div>
    </>
  );
}


/* ---------------- Pages: sections list + the selected section's options ---------------- */
function SectionsEditor() {
  const site = useSite();
  const { set, cycle } = site;
  const sections = secsOf(site, site.page);
  const put = (list: Section[], extra: Partial<{ sel: SecId }> = {}) => set({ ...withSecs(site, site.page, list), ...extra });
  const [drag, setDrag] = useState<SecId | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(false);
  /* The selected section, or the page's first when the selection belongs to another page. */
  const at = Math.max(0, sections.findIndex((x) => x.id === site.sel));
  const sel = sections[at]?.id ?? '';
  const step = (d: -1 | 1) => {
    const to = at + d;
    if (to < 0 || to >= sections.length) return;
    const list = [...sections];
    [list[at], list[to]] = [list[to], list[at]];
    put(list);
  };
  const selLabel = sections[at] ? labelOf(sections[at], cycle) : '';
  const move = (to: SecId) => {
    if (!drag || drag === to) return;
    const list = sections.filter((s) => s.id !== drag);
    list.splice(list.findIndex((s) => s.id === to), 0, sections.find((s) => s.id === drag)!);
    put(list);
  };
  return (
    <>
      <PagePicker />
      <div className="p-3 flex flex-col gap-1.5">
        {sections.map((s) => {
          const I = SEC_ICON[s.kind];
          return (
            <div key={s.id} draggable
              onDragStart={(e: DragEvent) => { e.dataTransfer.effectAllowed = 'move'; setDrag(s.id); }}
              onDragOver={(e) => { if (drag) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); move(s.id); setDrag(null); }}
              onDragEnd={() => setDrag(null)}
              className={cx('h-10 pl-1.5 pr-2.5 rounded-lg border flex items-center gap-2 transition-colors',
                sel === s.id ? 'border-[#93C5FD] bg-[#EFF6FF]' : 'border-line bg-white hover:border-[#D4D4D4]', drag === s.id && 'opacity-40')}>
              <DotsSixVertical size={14} className="text-[#7C8391] cursor-grab shrink-0" />
              <button type="button" onClick={() => set({ sel: s.id })} className="flex-1 min-w-0 h-full flex items-center gap-2 text-left focus-visible:outline-none">
                <I size={16} className={s.on ? 'text-gray-600' : 'text-gray-400'} />
                <span className={cx('text-sm truncate', s.on ? 'text-ink font-medium' : 'text-gray-500')}>{labelOf(s, cycle)}</span>
              </button>
              <Switch checked={s.on} label={`Show ${labelOf(s, cycle)}`} onChange={(v) => put(sections.map((x) => (x.id === s.id ? { ...x, on: v } : x)))} />
            </div>
          );
        })}
        <Button icon={Plus} onClick={() => setAdding(true)}>Add section</Button>
      </div>
      <div className="border-t border-line p-4">
        <div className="flex items-center gap-1 mb-3">
          <div className="flex-1 min-w-0 truncate text-xs font-medium text-gray-500 uppercase tracking-wide">{selLabel}</div>
          {/* Dragging needs a mouse; these move the selected section from the keyboard too. */}
          <button type="button" aria-label={`Move ${selLabel} up`} disabled={at === 0} onClick={() => step(-1)} className="size-7 rounded-lg text-gray-600 hover:bg-[#F5F5F5] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowUp size={14} /></button>
          <button type="button" aria-label={`Move ${selLabel} down`} disabled={at === sections.length - 1} onClick={() => step(1)} className="size-7 rounded-lg text-gray-600 hover:bg-[#F5F5F5] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowDown size={14} /></button>
        </div>
        <SectionOptions id={sel} />
        {/* A page keeps at least one section. */}
        {sections[at] && CUSTOM.includes(sections[at].kind) && sections.length > 1 && <Button variant="danger-ghost" size="sm" className="mt-3 -ml-2" onClick={() => setRemoving(true)}>Remove section</Button>}
      </div>
      {adding && <AddSectionDialog after={sel} onClose={() => setAdding(false)} />}
      <Confirm open={removing} onClose={() => setRemoving(false)} danger title={`Remove ${selLabel}?`} sub="It comes off the site when you publish."
        confirm="Remove" onConfirm={() => {
          const rest = sections.filter((x) => x.id !== sel);
          put(rest, { sel: rest[Math.max(0, at - 1)].id }); setRemoving(false); toast.success(`${selLabel} removed`);
        }} />
    </>
  );
}

/** Which page Pages edits. The pages are fixed: Home, the term page, the hall page and the legal pages. */
function PagePicker() {
  const s = useSite();
  const cur = s.pages.find((p) => p.id === s.page);
  const open = (page: string) => s.set({ page, sel: secsOf(s, page)[0]?.id ?? '' });
  return (
    <div className="p-3 pb-0 flex flex-col gap-2">
      <Select aria-label="Page" value={s.page} onChange={(e) => open(e.target.value)}>
        <option value={HOME}>Home</option>
        {s.pages.map((p) => <option key={p.id} value={p.id}>{pageTitle(p, s.cycle)}</option>)}
      </Select>
      {cur?.kind === 'hall' && (
        <>
          <Note tone="blue" icon={Info} title="One layout for every hall">Photos, room types and prices come from Properties.</Note>
          <Field label="Preview">
            <Select value={s.hallPrev} onChange={(e) => s.set({ hallPrev: e.target.value })}>{HALLS.map((h) => <option key={h.name}>{h.name}</option>)}</Select>
          </Field>
        </>
      )}
    </div>
  );
}

function SectionOptions({ id: secId }: { id: SecId }) {
  const s = useSite();
  const list = secsOf(s, s.page);
  const sec = list.find((x) => x.id === secId) ?? list[0];
  if (!sec) return null;
  const id = sec.kind;
  const patch = (p: Partial<Section>) => s.set(withSecs(s, s.page, list.map((x) => (x.id === sec.id ? { ...x, ...p } : x))));
  if (id === 'doc') return <Field label="Title"><Input value={sec.heading ?? ''} onChange={(e) => patch({ heading: e.target.value })} /></Field>;
  if (id === 'term') return <Note tone="blue" icon={Info} title={`Shows the ${s.cycle} term`}>Its name, dates and halls come from Terms.</Note>;
  if (id === 'hall') return <Note tone="blue" icon={Info} title="From Properties">Each hall’s photos, address, room types and prices.</Note>;
  if (id === 'hero') return (
    <div className="flex flex-col gap-3">
      <Field label="Headline"><Input value={s.headline} onChange={(e) => s.set({ headline: e.target.value })} /></Field>
      <Field label="Intro"><Textarea rows={3} value={s.intro} onChange={(e) => s.set({ intro: e.target.value })} /></Field>
      {(() => {
        const other = [...`${s.headline} ${s.intro}`.matchAll(/\b20\d{2}\/\d{2}\b/g)].map((m) => m[0]).find((c) => c !== s.cycle);
        return other ? <Note tone="amber" icon={Warning} title={`This mentions ${other}`}>Apply now opens {s.cycle}. Change one so they match.</Note> : null;
      })()}
    </div>
  );
  if (id === 'halls') return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="text-sm font-medium mb-2">Show</div>
        <div className="flex gap-5">
          {(['all', 'pick'] as const).map((m) => (
            <label key={m} className="h-6 flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input type="radio" name="hallsMode" checked={s.hallsMode === m} onChange={() => s.set({ hallsMode: m })} className="size-4 accent-[#2563EB]" />
              {m === 'all' ? 'All bookable' : 'Pick properties'}
            </label>
          ))}
        </div>
      </div>
      {s.hallsMode === 'pick' && (
        <div className="flex flex-col gap-1.5 pl-6">
          {HALLS.map((h) => <Check key={h.name} checked={s.picked.includes(h.name)} label={h.name}
            onChange={(v) => s.set({ picked: v ? HALLS.map((x) => x.name).filter((n) => n === h.name || s.picked.includes(n)) : s.picked.filter((n) => n !== h.name) })} />)}
        </div>
      )}
      <Check checked={s.live} onChange={(v) => s.set({ live: v })} label="Show live availability" />
      <Check checked={s.prices} onChange={(v) => s.set({ prices: v })} label="Show prices from term" />
      <Check checked={s.floor} onChange={(v) => s.set({ floor: v })} label="Show floor plans" />
      <Note tone="blue" icon={Info} title="Kept in sync">Rooms, prices and availability come from Properties and Terms.</Note>
    </div>
  );
  if (id === 'apply') return <Note tone="blue" icon={Info} title={`Opens the ${s.cycle} term`}>Change the term in Settings.</Note>;
  if (id === 'faqs') return <FaqEditor />;
  if (id === 'prices') return (
    <div className="flex flex-col gap-3">
      <Field label="Text"><Textarea rows={4} value={s.pricesText} onChange={(e) => s.set({ pricesText: e.target.value })} /></Field>
      <Note tone="blue" icon={Info} title="Kept in sync">Each hall’s prices come from Pricing.</Note>
    </div>
  );
  if (id === 'access') return <Field label="Text"><Textarea rows={4} value={s.accessText} onChange={(e) => s.set({ accessText: e.target.value })} /></Field>;
  if (id === 'contact') return (
    <div className="flex flex-col gap-3">
      <Field label="Email"><Input type="email" value={s.email} onChange={(e) => s.set({ email: e.target.value })} /></Field>
      <Field label="Phone"><Input type="tel" value={s.phone} onChange={(e) => s.set({ phone: e.target.value })} /></Field>
    </div>
  );
  /* Added sections */
  return (
    <div className="flex flex-col gap-3">
      <Field label="Heading"><Input value={sec.heading ?? ''} maxLength={80} onChange={(e) => patch({ heading: e.target.value, label: e.target.value || LIBRARY.find((l) => l.kind === id)!.label })} /></Field>
      {id !== 'cta' && <Field label="Text"><Textarea rows={4} value={sec.body ?? ''} onChange={(e) => patch({ body: e.target.value })} /></Field>}
      {id === 'media' && (
        <Field label="Photo">
          <div className="grid grid-cols-4 gap-2">
            {PHOTOS.map((ph) => (
              <button key={ph} type="button" aria-label="Use this photo" aria-pressed={sec.photo === ph} onClick={() => patch({ photo: ph })}
                className={cx('aspect-[4/3] rounded-md overflow-hidden ring-offset-2 focus-visible:outline-none', sec.photo === ph ? 'ring-2 ring-[#2563EB]' : 'hover:opacity-80')}>
                <img src={ph} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>
        </Field>
      )}
      {id === 'cta' && <>
        <Field label="Button text"><Input value={sec.button ?? ''} maxLength={30} onChange={(e) => patch({ button: e.target.value })} /></Field>
        <Field label="Button goes to"><Select value={sec.link} onChange={(e) => patch({ link: e.target.value })}>{LINKS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
      </>}
    </div>
  );
}

/** FAQs: each a question and an answer, in the order shown; the first opens on the site. */
function FaqEditor() {
  const s = useSite();
  const put = (faqs: Faq[]) => s.set({ faqs });
  const [open, setOpen] = useState<string | null>(s.faqs[0]?.id ?? null);
  const btn = 'size-7 rounded-lg text-gray-600 hover:bg-[#F5F5F5] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <div className="flex flex-col gap-2">
      {s.faqs.map((f, i) => {
        const on = open === f.id;
        return (
          <div key={f.id} className={cx('rounded-lg border bg-white', on ? 'border-[#93C5FD]' : 'border-line hover:border-[#D4D4D4]')}>
            <div className="flex items-center gap-1 pl-3 pr-1.5 py-1.5">
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : f.id)} className="flex-1 min-w-0 py-1 text-left text-sm font-medium truncate focus-visible:outline-none">{f.q || 'Untitled question'}</button>
              <button type="button" aria-label={`Move ${f.q} up`} disabled={i === 0} onClick={() => { const l = [...s.faqs]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; put(l); }} className={btn}><ArrowUp size={14} /></button>
              <button type="button" aria-label={`Move ${f.q} down`} disabled={i === s.faqs.length - 1} onClick={() => { const l = [...s.faqs]; [l[i + 1], l[i]] = [l[i], l[i + 1]]; put(l); }} className={btn}><ArrowDown size={14} /></button>
            </div>
            {on && (
              <div className="border-t border-line p-3 flex flex-col gap-3">
                <Field label="Question"><Input value={f.q} maxLength={120} onChange={(e) => put(s.faqs.map((x) => (x.id === f.id ? { ...x, q: e.target.value } : x)))} /></Field>
                <Field label="Answer"><Textarea rows={3} value={f.a} onChange={(e) => put(s.faqs.map((x) => (x.id === f.id ? { ...x, a: e.target.value } : x)))} /></Field>
                <Button variant="danger-ghost" size="sm" className="self-start -ml-2" onClick={() => { put(s.faqs.filter((x) => x.id !== f.id)); toast.success('Question removed'); }}>Remove</Button>
              </div>
            )}
          </div>
        );
      })}
      {!s.faqs.length && <p className="text-sm text-[#737373]">No questions yet.</p>}
      <Button icon={Plus} onClick={() => { const id = `q${Date.now().toString(36)}`; put([...s.faqs, { id, q: 'New question', a: '' }]); setOpen(id); }}>Add a question</Button>
    </div>
  );
}

/** Add section: the section library. The new section lands under the selected one and opens. */
function AddSectionDialog({ after, onClose }: { after: SecId; onClose: () => void }) {
  const s = useSite();
  const add = (l: (typeof LIBRARY)[number]) => {
    const sec: Section = { id: `${l.kind}_${Date.now().toString(36)}`, kind: l.kind, label: l.label, on: true, ...l.make() };
    sec.label = sec.heading || l.label;
    const list = [...secsOf(s, s.page)];
    list.splice(list.findIndex((x) => x.id === after) + 1, 0, sec);
    s.set({ ...withSecs(s, s.page, list), sel: sec.id });
    onClose();
    toast.success(`${l.label} added`);
  };
  return (
    <Dialog open onClose={onClose} width={680} title="Add section" footer={<Button onClick={onClose}>Cancel</Button>}>
      <div className="grid grid-cols-3 gap-3">
        {LIBRARY.map((l) => {
          const I = SEC_ICON[l.kind];
          return (
            <button key={l.kind} type="button" onClick={() => add(l)}
              className="rounded-xl border border-line p-4 flex flex-col items-start justify-start text-left hover:border-[#93C5FD] hover:bg-[#F5F9FF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {/* The shared icon tile (avatar finish), one tone per kind (2026-12-03). */}
              <IconTile icon={I} tone={l.tone} size={36} />
              <span className="block mt-3 text-sm font-medium">{l.label}</span>
              <span className="block text-xs text-[#737373] mt-0.5">{l.sub}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[#737373] mt-4">It goes under the selected section. Drag it to move it.</p>
    </Dialog>
  );
}

/* ---------------- Theme ---------------- */
function ThemeEditor() {
  const s = useSite();
  return (
    <div className="p-4 flex flex-col gap-5">
      <Field label="Logo and brand colour" hint="Shared with emails and the off-campus portal.">
        <SharedBrand stacked />
      </Field>
      <Field label="Font">
        <Select value={s.font} onChange={(e) => s.set({ font: e.target.value })}>
          {['Geist', 'Inter', 'Georgia'].map((f) => <option key={f}>{f}</option>)}
        </Select>
      </Field>
      <Field label="Corners">
        <Tabs variant="segmented" value={s.corners} onChange={(v) => s.set({ corners: v })} tabs={[{ id: 'soft', label: 'Rounded' }, { id: 'square', label: 'Square' }]} />
      </Field>
    </div>
  );
}

/* ---------------- Settings ---------------- */
function SettingsEditor() {
  const s = useSite();
  return (
    <div className="p-4 flex flex-col gap-5">
      <Field label="Site name"><Input value={s.name} onChange={(e) => s.set({ name: e.target.value })} /></Field>
      <Field label="Address">
        <div className="h-8 px-2.5 rounded-lg border border-line bg-[#FAFAFA] flex items-center gap-2 text-sm">
          <Globe size={14} className="text-gray-400" /><span className="flex-1 truncate">accommodation.durham.ac.uk</span>
          <button type="button" aria-label="Copy address" onClick={() => toast.success('Address copied')} className="text-gray-500 hover:text-ink"><Copy size={14} /></button>
        </div>
      </Field>
      <Field label="Apply now opens">
        <Select value={s.cycle} onChange={(e) => s.set({ cycle: e.target.value })}>{['2027/28', '2026/27'].map((c) => <option key={c}>{c}</option>)}</Select>
      </Field>
      <Row title="Show in search engines" sub={s.password ? 'Off while the site is password protected.' : 'Google and Bing can list the site.'}>
        <Switch checked={s.seo && !s.password} label="Show in search engines" onChange={(v) => { if (v && s.password) { toast.error('Turn off Password protect first'); return; } s.set({ seo: v }); }} />
      </Row>
      <Row title="Password protect" sub="Only people with the password can see it."><Switch checked={s.password} onChange={(v) => s.set(v ? { password: true, seo: false } : { password: false })} label="Password protect" /></Row>
      {s.password && (
        <Field label="Site password" hint={s.pw.trim().length >= 8 ? 'Share it with residents who should see the site.' : 'At least 8 characters. Needed before you publish.'}>
          <Input type="password" autoComplete="new-password" value={s.pw} onChange={(e) => s.set({ pw: e.target.value })} />
        </Field>
      )}
    </div>
  );
}
const Row = ({ title, sub, children }: { title: string; sub: string; children: ReactNode }) => (
  <div className="flex items-center gap-3"><div className="flex-1"><div className="text-sm font-medium">{title}</div><div className="text-xs text-[#737373] mt-0.5">{sub}</div></div>{children}</div>
);

/* ---------------- Live preview ---------------- */
function Preview() {
  const s = useSite();
  const brand = useBrand().colour;
  const r = s.corners === 'soft' ? 'rounded-lg' : 'rounded-none';
  const block = (id: SecId, body: ReactNode) => (
    <section key={id} onClick={() => s.set({ sel: id })}
      className={cx('relative px-6 py-5 cursor-pointer', s.sel === id ? 'shadow-[inset_0_0_0_1.5px_#93C5FD]' : 'hover:shadow-[inset_0_0_0_1px_#E5E5E5]')}>
      {body}
    </section>
  );
  const bodyFor = (mobile: boolean, x: Section): ReactNode => ({
    hero: (
      <div className="py-3">
        {/* Inside the builder the preview sits under the page's own h1, so its headings step down one level. */}
        <h2 className={cx('font-semibold text-[#0A0A0A]', mobile ? 'text-xl' : 'text-[28px] leading-9')}>{s.headline}</h2>
        <p className="text-sm text-[#737373] mt-2 max-w-[520px]">{s.intro}</p>
      </div>
    ),
    halls: (
      <>
        <h3 className="text-base font-semibold mb-3">Properties & accommodation types</h3>
        <div className={cx('grid gap-3', mobile ? 'grid-cols-1' : 'grid-cols-3')}>
          {HALLS.filter((h) => s.hallsMode === 'all' || s.picked.includes(h.name)).map((h) => (
            <div key={h.name} className={cx('border border-line overflow-hidden bg-white', r)}>
              <div className="h-16 bg-[#F5F5F5] flex items-center justify-center text-gray-400"><Buildings size={20} /></div>
              <div className="p-3">
                <div className="text-sm font-semibold">{h.name}</div>
                <div className="text-xs text-[#525252] mt-0.5">{choicesOf(h).join(' · ')}</div>
                {s.prices && <div className="text-xs text-[#737373] mt-0.5">From £{h.from}/{h.per} · {h.lengths}</div>}
                {s.live && <div className="mt-2 h-6 px-2 rounded-md bg-[#E8F7EE] text-xs font-medium text-[#087A43] flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[#0B8A4C]" />{h.left} rooms left</div>}
                {s.floor && <div className="mt-2 text-xs font-medium" style={{ color: brand }}>View floor plan</div>}
              </div>
            </div>
          ))}
        </div>
      </>
    ),
    term: (
      <div className="py-2">
        <div className="font-mono text-xs uppercase tracking-wide text-[#737373]">Apply</div>
        <h2 className={cx('font-semibold text-[#0A0A0A] mt-1', mobile ? 'text-xl' : 'text-[28px] leading-9')}>{s.cycle}</h2>
        <p className="text-sm text-[#737373] mt-2">Applications {CYCLES[s.cycle] ?? 'are open'} · Stay from 1 September</p>
        <span className={cx('mt-4 h-8 px-3 text-sm font-medium text-white inline-flex items-center', r)} style={{ background: brand }}>Start your application</span>
      </div>
    ),
    hall: (() => {
      const h = HALLS.find((x) => x.name === s.hallPrev) ?? HALLS[0];
      return (
        <div>
          <div className={cx('h-40 bg-[#F5F5F5] flex items-center justify-center text-gray-400', r)}><Buildings size={24} /></div>
          <h2 className={cx('font-semibold text-[#0A0A0A] mt-4', mobile ? 'text-xl' : 'text-[28px] leading-9')}>{h.name}</h2>
          <p className="text-sm text-[#737373] mt-1">Durham · {h.left} rooms left</p>
          <h3 className="text-base font-semibold mt-5 mb-1">Accommodation types</h3>
          {choicesOf(h).map((c) => (
            <div key={c} className="py-2.5 border-b border-[#F5F5F5] flex items-center gap-3 text-sm"><span className="flex-1">{c}</span>{s.prices && <span className="text-[#737373]">From £{h.from}/{h.per}</span>}</div>
          ))}
          <div className="mt-4 text-sm font-medium" style={{ color: brand }}>Ask a question</div>
        </div>
      );
    })(),
    prices: <><h3 className="text-base font-semibold mb-1">Prices & terms</h3><p className="text-sm text-[#737373] whitespace-pre-line">{s.pricesText}</p></>,
    apply: (
      <div className={cx('p-4 flex items-center gap-4 text-white', r, mobile && 'flex-col items-start')} style={{ background: brand }}>
        <div className="flex-1"><div className="text-sm font-semibold">Applications for {s.cycle} {CYCLES[s.cycle] ?? 'are open'}</div><div className="text-xs opacity-80 mt-0.5">Choose a college and an accommodation type.</div></div>
        {/* Inline white, not bg-white: the button sits on the brand colour, so dark mode mustn't darken it. */}
        <span className={cx('h-8 px-3 text-sm font-medium flex items-center', r)} style={{ background: '#fff', color: brand }}>Apply now</span>
      </div>
    ),
    faqs: <><h3 className="text-base font-semibold mb-2">FAQs</h3>{s.faqs.map((f, i) => (
      <div key={f.id} className="py-2.5 border-b border-[#F5F5F5]">
        <div className="flex items-center gap-2 text-sm font-medium"><span className="flex-1">{f.q}</span><span className="text-[#737373]">{i === 0 ? '−' : '+'}</span></div>
        {i === 0 && f.a && <p className="text-sm text-[#737373] mt-1.5 whitespace-pre-line">{f.a}</p>}
      </div>
    ))}</>,
    access: <><h3 className="text-base font-semibold mb-1">Accessibility & support</h3><p className="text-sm text-[#737373] whitespace-pre-line">{s.accessText}</p></>,
    contact: <><h3 className="text-base font-semibold mb-1">Contact</h3><p className="text-sm text-[#737373]">{[s.email, s.phone].filter(Boolean).join(' · ')}</p></>,
    doc: (
      <div className="pt-4 pb-1 max-w-[640px]">
        <h2 className={cx('font-semibold text-[#0A0A0A]', mobile ? 'text-xl' : 'text-[28px] leading-9')}>{x.heading}</h2>
        <p className="text-sm text-[#737373] mt-2">Last updated 1 December 2026 · Questions? {s.email}</p>
      </div>
    ),
    text: <><h3 className="text-base font-semibold mb-1">{x.heading}</h3><p className="text-sm text-[#737373] whitespace-pre-line max-w-[640px]">{x.body}</p></>,
    media: (
      <div className={cx('grid gap-5 items-center', mobile ? 'grid-cols-1' : 'grid-cols-2')}>
        {x.photo && <img src={x.photo} alt="" className={cx('w-full aspect-[4/3] object-cover', r)} />}
        <div><h3 className="text-base font-semibold mb-1">{x.heading}</h3><p className="text-sm text-[#737373] whitespace-pre-line">{x.body}</p></div>
      </div>
    ),
    cta: (
      <div className={cx('border border-line p-5 flex items-center gap-4', r, mobile && 'flex-col items-start')}>
        <div className="flex-1 text-base font-semibold">{x.heading}</div>
        {x.button && <span className={cx('h-8 px-3 text-sm font-medium text-white flex items-center', r)} style={{ background: brand }}>{x.button}</span>}
      </div>
    ),
  })[x.kind];
  const open = (page: string) => s.set({ page, sel: secsOf(s, page)[0]?.id ?? '' });
  return (
    <SiteFrame path={pathOf(s.pages.find((p) => p.id === s.page), s.cycle, s.hallPrev)} page={s.page} onPage={open}>
      {(mobile) => (
        <div className="pb-4" style={{ background: `linear-gradient(180deg, ${brand}0D 0, transparent 160px)` }}>
          {secsOf(s, s.page).filter((x) => x.on).map((x) => block(x.id, bodyFor(mobile, x)))}
          {!secsOf(s, s.page).some((x) => x.on) && <div className="py-16 text-center text-sm text-[#737373]">Turn on a section to see it here.</div>}
        </div>
      )}
    </SiteFrame>
  );
}

/** The preview's browser window: Desktop / Mobile switch, address bar and the site's header, around `children(mobile)`. */
export function SiteFrame({ path = '', page, onPage, children }: { path?: string; /** In Pages: the open page, and how the menu opens another. */ page?: string; onPage?: (id: string) => void; children: (mobile: boolean) => ReactNode }) {
  const s = useSite();
  const brand = useBrand().colour;
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const r = s.corners === 'soft' ? 'rounded-lg' : 'rounded-none';
  const font = s.font === 'Georgia' ? 'Georgia, serif' : s.font === 'Inter' ? 'Inter, sans-serif' : undefined;
  const mobile = device === 'mobile';
  const applyOn = s.sections.find((x) => x.id === 'apply')?.on;
  return (
    <div className="flex-1 min-w-0 min-h-0 bg-[#FAFAFA] overflow-hidden p-5 flex flex-col gap-3">
      {/* Only the site scrolls: the device switch, the address bar and the site header stay put (2026-12-03). */}
      <div className="shrink-0 flex items-center">
        <Tabs variant="segmented" value={device} onChange={setDevice} tabs={[{ id: 'desktop', label: 'Desktop', icon: Monitor }, { id: 'mobile', label: 'Mobile', icon: DeviceMobile }]} />
        <span className="ml-auto text-xs text-[#737373]">Preview · not live</span>
      </div>
      <div className={cx('flex-1 min-h-0 mx-auto w-full rounded-xl border border-line bg-white shadow-card overflow-hidden flex flex-col', mobile ? 'max-w-[390px]' : 'max-w-[1040px]')} style={{ fontFamily: font }}>
        <div className="shrink-0 h-9 px-3 border-b border-line bg-[#FAFAFA] flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#F87171]" /><span className="size-2.5 rounded-full bg-[#FBBF24]" /><span className="size-2.5 rounded-full bg-[#34D399]" />
          <span className="ml-3 h-6 px-2.5 rounded-md border border-line bg-white text-xs text-[#737373] flex items-center truncate">accommodation.durham.ac.uk{path}</span>
        </div>
        <header className="shrink-0 h-14 px-6 border-b border-line flex items-center gap-3">
          <span className={cx('size-7 text-white text-sm font-semibold flex items-center justify-center shrink-0', r)} style={{ background: brand }}>D</span>
          {/* The site name goes home; the menu lists the other pages. In Pages they open that page here. */}
          <button type="button" disabled={!onPage} onClick={() => onPage?.(HOME)} className="text-sm font-semibold truncate disabled:cursor-default">{s.name}</button>
          {!mobile && <nav className="ml-auto flex items-center gap-4 text-sm text-[#737373]">
            {s.pages.filter((p) => p.kind !== 'legal').map((p) => <button key={p.id} type="button" disabled={!onPage} onClick={() => onPage?.(p.id)}
              className={cx('disabled:cursor-default', page === p.id ? 'text-[#0A0A0A] font-medium' : onPage && 'hover:text-[#0A0A0A]')}>{p.kind === 'term' ? s.cycle : p.kind === 'hall' ? 'Halls' : p.title}</button>)}
            {applyOn && <span className={cx('h-8 px-3 text-white font-medium flex items-center', r)} style={{ background: brand }}>Apply now</span>}</nav>}
        </header>
        {/* The page scrolls inside the window and fills it, so the footer sits at the bottom of a short page. */}
        <div data-site-scroll className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        <div className="flex-[1_0_auto]">{children(mobile)}</div>
        {/* The legal pages sit in the footer. */}
        <footer className="shrink-0 h-12 px-6 border-t border-line flex items-center gap-4 text-xs text-[#737373]">
          <span className="mr-auto">© {s.name}</span>
          {s.pages.filter((p) => p.kind === 'legal').map((p) => <button key={p.id} type="button" disabled={!onPage} onClick={() => onPage?.(p.id)}
            className={cx('disabled:cursor-default', page === p.id ? 'text-[#0A0A0A] font-medium' : onPage && 'hover:text-[#0A0A0A]')}>{p.title}</button>)}
        </footer>
        </div>
      </div>
    </div>
  );
}
