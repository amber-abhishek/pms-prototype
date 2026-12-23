import {
  LayoutDashboard, CircleCheck, Inbox, Wrench, UserCheck, Building, Grid3x3, ChartColumn, Network, TextCursorInput, Wallet,
  Send, CalendarCheck, Users, ArrowsLeftRight, Megaphone, House, MessageSquare, Settings,
  Globe, Monitor, Landmark, MapPin, Shield, Mail, Bell, Plug, Tag,
  Warehouse, Gauge, Library, CalendarClock, Repeat, BedDouble, BookUser, ScrollText, History, AppWindow, ChartLine, FileArrowUp,
  CalendarBlank, SlidersHorizontal, CreditCard, Stack, ShareNetwork, ClipboardText, type Icon,
} from './components/icons';
import type { Role } from './data/store';
import { useHome, myOpenCount } from './data/home';
import { useInv } from './data/inventory';
import { useAlloc, appCounts, offerCounts } from './data/allocations';
import { useRms } from './data/residents';
import { useOc } from './data/offcampus';
import { useOrg } from './data/org';
import { useWorkspace } from './data/workspace';

/** Live counts for the panel, read from each module's own store. */
export function useNavCounts() {
  const tasks = useHome((s) => s.rows.main);
  const props = useInv((s) => s.properties.length);
  const alloc = useAlloc();
  const faults = useRms((s) => s.faults);
  const requests = useRms((s) => s.requests);
  const oc = useOc();
  const org = useOrg();
  const schedules = useWorkspace((s) => s.schedules.length);
  return {
    tasks: myOpenCount(tasks),
    properties: props,
    toReview: appCounts(alloc).review,
    offers: offerCounts(alloc).open,
    maintenance: faults.filter((f) => f.status !== 'Fixed').length,
    requests: requests.filter((r) => r.status === 'Open').length,
    landlords: oc.landlords.filter((l) => l.status === 'Submitted').length,
    reviews: oc.reviews.filter((r) => r.status === 'Under review').length,
    enquiries: oc.enquiries.filter((e) => (e.status ?? 'New') === 'New').length,
    campuses: org.campuses.length,
    members: org.members.length,
    schedules,
  };
}
export type NavCounts = ReturnType<typeof useNavCounts>;

/** A view inside a page (its ?tab=), shown under the row only while that page is open. */
export type NavSub = { label: string; tab: string; count?: (c: NavCounts) => number };
export type NavItem = { label: string; to: string; icon: Icon; count?: (c: NavCounts) => number; /** A size, not work to do (7 properties): left out of a closed module's rolled-up count. */ total?: boolean; /** A tooltip on the count (2026-11-27), e.g. Enquiries: they're for owners to answer, so nothing to do here. */ countTip?: string; alert?: boolean; soon?: boolean; sub?: NavSub[]; /** The row itself opens a landing page (no tab); its sub rows are the tabs. */ landing?: boolean };
export type NavSection = { label?: string; action?: string; pinned?: boolean; items: NavItem[]; };
export type Module = {
  id: string; label: string; icon: Icon; home: string; match: (path: string) => boolean;
  subtitle?: string; sections: NavSection[]; locked?: boolean; roles: Role[]; group: 'top' | 'modules' | 'bottom';
};

const starts = (...p: string[]) => (path: string) => p.some((x) => path === x || path.startsWith(x + '/'));

export const modules: Module[] = [
  /* Overview, My tasks and Activity are top-level rows of their own, with no Home group over them (2026-11-13). */
  {
    id: 'overview', label: 'Overview', icon: LayoutDashboard, home: '/', group: 'top', roles: ['admin', 'offcampus'],
    match: (p) => p === '/',
    sections: [{ items: [{ label: 'Overview', to: '/', icon: LayoutDashboard }] }],
  },
  {
    id: 'tasks', label: 'My tasks', icon: CircleCheck, home: '/tasks', group: 'top', roles: ['admin', 'offcampus'],
    match: starts('/tasks'),
    sections: [{ items: [{ label: 'My tasks', to: '/tasks', icon: CircleCheck, count: (c) => c.tasks }] }],
  },
  {
    id: 'inventory', label: 'Properties', icon: Warehouse, home: '/properties', group: 'modules', roles: ['admin'], subtitle: 'CMS',
    match: starts('/properties'),
    sections: [
      { items: [
        { label: 'All properties', to: '/properties', icon: Building, count: (c) => c.properties, total: true },
        { label: 'Units', to: '/properties/units', icon: Grid3x3 },
      ] },
      { label: 'Setup', items: [
        { label: 'Property layouts', to: '/properties/layouts', icon: Stack },
        { label: 'Custom fields', to: '/properties/custom-fields', icon: TextCursorInput },
        { label: 'Tags', to: '/properties/tags', icon: Tag },
        { label: 'Pricing', to: '/properties/pricing', icon: Wallet },
        { label: 'Imports', to: '/properties/imports', icon: FileArrowUp },
      ] },
    ],
  },
  {
    id: 'allocations', label: 'Allocations', icon: CalendarCheck, home: '/allocations/occupancy', group: 'modules', roles: ['admin'], subtitle: 'BMS',
    match: starts('/allocations'),
    sections: [{ items: [
      /* Occupancy moved here from Properties and leads the module (2026-12-02). */
      { label: 'Occupancy', to: '/allocations/occupancy', icon: Gauge },
      { label: 'Applications', to: '/allocations/applications', icon: Inbox, count: (c) => c.toReview },
      { label: 'Offers', to: '/allocations/offers', icon: Send, count: (c) => c.offers },
      { label: 'Bookings', to: '/allocations/bookings', icon: BedDouble },
      { label: 'Terms', to: '/allocations/cycles', icon: Repeat },
    ] }],
  },
  {
    id: 'residents', label: 'Residents', icon: Users, home: '/residents', group: 'modules', roles: ['admin'], subtitle: 'RMS',
    match: starts('/residents'),
    sections: [{ items: [
      { label: 'Residents', to: '/residents', icon: BookUser },
      { label: 'Repairs', to: '/residents/maintenance', icon: Wrench, alert: true, count: (c) => c.maintenance },
      { label: 'Requests', to: '/residents/requests', icon: ArrowsLeftRight, count: (c) => c.requests },
      { label: 'Notices', to: '/residents/notices', icon: Megaphone },
      { label: 'Setup', to: '/residents/setup', icon: SlidersHorizontal },
    ] }],
  },
  {
    id: 'offcampus', label: 'Off-campus', icon: Globe, home: '/offcampus/approvals', group: 'modules', roles: ['admin', 'offcampus'], subtitle: 'durham-homes.ac.uk',
    match: starts('/offcampus'),
    sections: [
      /* One Approvals page for owner and listing approvals (2026-11-19); its count is everything waiting on you.
         One Listings page for owner and partner listings (2026-11-23); Owners / Partners is a switch in its header. */
      { items: [
        { label: 'Approvals', to: '/offcampus/approvals', icon: UserCheck, count: (c) => c.landlords + c.reviews },
        { label: 'Listings', to: '/offcampus/listings', icon: House },
        { label: 'Enquiries', to: '/offcampus/enquiries', icon: MessageSquare, count: (c) => c.enquiries, countTip: 'New enquiries. No action needed: owners reply to these.' },
        { label: 'Off-campus portal', to: '/offcampus/portal', icon: AppWindow },
      ] },
    ],
  },
  {
    id: 'site', label: 'Booking site', icon: Monitor, home: '/site', group: 'modules', roles: ['admin'], subtitle: 'accommodation.durham.ac.uk',
    match: starts('/site'),
    /* Pages, Theme and Settings are page tabs inside Site editor; Form is its own row (2026-12-03). */
    sections: [
      { items: [
        { label: 'Site editor', to: '/site', icon: Monitor },
        { label: 'Form', to: '/site/form', icon: ClipboardText },
        { label: 'Publishing history', to: '/site/history', icon: History },
      ] },
    ],
  },
  {
    id: 'reports', label: 'Reports', icon: ChartColumn, home: '/reports', group: 'bottom', roles: ['admin'],
    match: starts('/reports'),
    sections: [{ items: [
      { label: 'Occupancy', to: '/reports', icon: ChartLine },
      { label: 'Library', to: '/reports/library', icon: Library },
      { label: 'Scheduled', to: '/reports/library?tab=scheduled', icon: CalendarClock, count: (c) => c.schedules, total: true },
      { label: 'Shared with me', to: '/reports/library?tab=shared', icon: ShareNetwork },
    ] }],
  },
  {
    id: 'org', label: 'Organisation', icon: Landmark, home: '/org/campuses', group: 'bottom', roles: ['admin'],
    match: starts('/org'),
    sections: [{ items: [
      { label: 'Locations', to: '/org/campuses', icon: MapPin, count: (c) => c.campuses, total: true },
      { label: 'Roles and access', to: '/org/people', icon: Shield, count: (c) => c.members, total: true },
      { label: 'Teams', to: '/org/teams', icon: Network },
      { label: 'Activity log', to: '/org/activity', icon: ScrollText },
    ] }],
  },
  {
    id: 'settings', label: 'Settings', icon: Settings, home: '/settings', group: 'bottom', roles: ['admin', 'offcampus'],
    match: starts('/settings'),
    sections: [{ items: [
      { label: 'General', to: '/settings', icon: SlidersHorizontal },
      { label: 'Letting year', to: '/settings/academic-year', icon: CalendarBlank },
      { label: 'Notifications', to: '/settings/notifications', icon: Bell },
      { label: 'Payments', to: '/settings/payments', icon: CreditCard },
      { label: 'Integrations', to: '/settings/integrations', icon: Plug },
      { label: 'Emails', to: '/settings/emails', icon: Mail },
    ] }],
  },
];

/** Work waiting in a module, for its closed row: every page count except sizes (7 properties). Red when any of it is an alert (repairs). */
export function rollup(m: Module, counts: NavCounts) {
  let n = 0; let alert = false;
  for (const s of m.sections) for (const it of s.items) {
    if (it.total || !it.count) continue;
    const c = it.count(counts);
    if (c > 0) { n += c; if (it.alert) alert = true; }
  }
  return { n, alert };
}

export const moduleFor = (path: string) => modules.find((m) => m.match(path)) ?? modules[0];
const HOME_IDS = ['overview', 'tasks', 'activity'];

/** Every page, for the ⌘K palette. */
export const allPages = modules.flatMap((m) => m.sections.flatMap((s) => s.items.filter((i) => !i.soon && !m.locked).map((i) => ({ ...i, module: m.label, moduleId: m.id, roles: m.roles }))));
export type Page = (typeof allPages)[number];

/** Pages that can be pinned to Home: every module page except Home's own, one entry per target. */
export const pinnable = allPages.filter((p, i, a) => !HOME_IDS.includes(p.moduleId) &&a.findIndex((q) => q.to === p.to) === i);
