import { create } from 'zustand';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTrailTracker } from '../lib/trail';
import { useAuth } from '../data/auth';
import { SigningOut } from '../pages/auth/Login';
import { ArrowCounterClockwise, ChevronDown, ChevronRight, ChevronsUpDown, Monitor, Moon, Palette as PaletteIcon, Sun, Tray, UserCircle, Check as CheckIcon, Lock, PinOff, Plus, SidebarSimple, SignOut } from '../components/icons';
import { toast } from 'sonner';
import { modules, moduleFor, pinnable, useNavCounts, type Module, type NavCounts, type NavItem } from '../nav';
import { usePins, isCurrent, useNavHref, useNavPath, within } from '../data/pins';
import { useDb, type Role } from '../data/store';
import { cx, Pill } from '../components/ui';
import { OrgLogo, PersonPhoto } from '../components/Logo';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../components/shadcn/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../components/shadcn/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '../components/shadcn/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../components/shadcn/command';
import { Palette } from './Palette';
import { useNavOpen } from '../data/navOpen';
import { Switch } from '../components/shadcn/switch';
import { useTheme, type ThemeMode } from '../data/theme';
import { ACCENTS, useAccent } from '../data/accent';
import { useEmpty } from '../data/empty';
import { NoAccess } from '../pages/Misc';
import { SHELL_VERSIONS, useShellVersion } from '../data/shellVersion';
import { ShellV2 } from './ShellV2';

/* Amber Connect shell (Figma 3882:39269, code: amber-connect NavigationMenu). One sidebar, 256px (68 folded with ⌘.),
   #FAFAFA with a right line: 56px logo header, 36px rows (8/12 padding, r8, 4px apart, 16px icons), the selected row
   raised white with a hairline edge and blue label, a 59px profile footer. Hover moves the row 2px, it never tints it.
   PMS adds what Connect's flat list doesn't need: the open module's pages hang under it on a guide line. */
export function Shell() {
  const { pathname, search } = useLocation();
  useTrailTracker();
  const role = useDb((s) => s.role);
  const [open, setOpen] = useState(true);
  const [palette, setPalette] = useState(false);
  /* Page scroll: mark <main> once the table header is stuck under the page header, so its line runs edge to edge. */
  const mainRef = useRef<HTMLElement>(null);
  const onMainScroll = () => {
    const m = mainRef.current; if (!m) return;
    const th = m.querySelector('[data-scroller] thead, [data-scroller] [data-head]');
    const stuck = !!th && m.scrollTop > 0 && th.getBoundingClientRect().top - m.getBoundingClientRect().top <= 56.5 + (parseFloat(m.style.getPropertyValue('--tb-h')) || 0);
    if (stuck !== m.hasAttribute('data-stuck')) m.toggleAttribute('data-stuck', stuck);
  };
  /* A new page starts at the top. Opening a property (or the wizard) over the Properties list only changes the overlay, so
     the list keeps its scroll (2026-11-29): /properties, /properties/new and /properties/:id count as one page. */
  const pageOf = (p: string) => (/^\/properties(\/(?!units$|occupancy$|layouts$|custom-fields$|tags$|pricing$|imports$|structures$|rent-fees$)[^/]+)?$/.test(p) ? '/properties' : p);
  /* Panels and modals that open over a list at their own path keep the list's scroll too (2026-11-29): a resident's
     sheet (/residents/:id), a notice draft (/residents/notices/:id), a location (/org/campuses/:id). */
  const pageOfAll = (p: string) =>
    /^\/residents\/(?!maintenance|requests|notices|setup)[^/]+$/.test(p) ? '/residents'
    : /^\/residents\/notices\/[^/]+$/.test(p) ? '/residents/notices'
    : /^\/org\/campuses\/[^/]+$/.test(p) ? '/org/campuses'
    : pageOf(p);
  const page = pageOfAll(pathname);
  useEffect(() => { const m = mainRef.current; if (m) { m.scrollTop = 0; m.removeAttribute('data-stuck'); } }, [page]);
  const via = usePins((s) => s.via);
  const pins = usePins((s) => s.pins);
  const path = useNavPath(pathname);
  /* Opened from a pin: Home stays open while you are on any pinned page (or a page under one). */
  const fromPin = !!via && pins.some((p) => within(p, path));
  useEffect(() => {
    const st = usePins.getState();
    if (st.pending) usePins.setState({ pending: null });
    if (st.via && !st.pins.some((p) => within(p, pathname))) st.setVia(null);
  }, [pathname, search]);
  /* A page outside every module (Profile) still shows Home's sidebar, but under an id no row matches, so nothing is selected. */
  const mod = fromPin ? modules[0] : modules.some((m) => m.match(path)) ? moduleFor(path) : { ...modules[0], id: '__none' };
  const visible = modules.filter((m) => m.roles.includes(role));
  const allowed = moduleFor(pathname).roles.includes(role);
  const emptyKey = useEmpty((s) => s.on);
  const signedIn = useAuth((s) => s.signedIn);
  const version = useShellVersion((s) => s.version);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); }
      if ((e.metaKey || e.ctrlKey) && e.key === '.') { e.preventDefault(); setOpen((p) => !p); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  if (!signedIn) return <Navigate to="/login" replace />;

  const toggle = () => setOpen((p) => !p);
  const main = <main ref={mainRef} onScroll={onMainScroll} className="pms-main flex-1 min-w-0 flex flex-col bg-white">{allowed ? <Outlet key={emptyKey ? 'empty' : 'full'} /> : <NoAccess />}</main>;
  /* Two shells over the same pages, switched from the account menu (data/shellVersion): v1 is the single sidebar,
     v2 a rail with the open module's pages in a panel. */
  return (
    <>
      {version === 'v2' ? <ShellV2 visible={visible} active={mod} panelOpen={open} onToggle={toggle} userMenu={<UserMenu rail />}>{main}</ShellV2>
        : (
          <div className="h-full flex bg-white min-w-[1024px]">
            <Sidebar visible={visible} active={mod} collapsed={!open} onToggle={toggle} />
            {main}
          </div>
        )}
      <Palette open={palette} onClose={() => setPalette(false)} />
    </>
  );
}

/** Connect 2.0 sidebar (3095:16041) selected row: white, 1px #E5E5E5, 0 1 2 -1 and 0 1 3 0 drops at 10%, blue #2563EB medium label and icon (2026-11-13). */
const RAISED = 'bg-white !border-[#E5E5E5] shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[#2563EB] font-medium [&>svg:first-child]:text-[#2563EB]';
/** Rows: 14px, 8px padding, 8px gap, r8, packed with no gap. Hover nudges 2px right (Connect's whileHover x: 2). */
const ROW = 'flex items-center gap-2 rounded-lg border border-transparent text-sm leading-5 outline-none transition-[transform,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring';
/* Figma 3884:39810: idle module labels #3F404D at 80%, icons solid #3F404D. Hover (Connect) nudges right 2px and scales 1.02 over 0.3s, no colour change. */
const HOVER = 'hover:translate-x-0.5 hover:scale-[1.02]';
const IDLE = `text-[#3F404D]/80 [&>svg:first-child]:text-[#3F404D]/80 ${HOVER}`;
/* Page rows under a module: #3F404D at 90%, regular. */
const IDLE_SUB = `text-[#3F404D]/90 [&>svg:first-child]:text-[#3F404D]/90 ${HOVER}`;
/** Figma divider: a 1px #E5E5E5 line, 8px in from the rows, 8px above and below. */
function NavDivider() {
  return <div className="shrink-0 p-2" aria-hidden><div className="h-px bg-[#E5E5E5]" /></div>;
}
/* The open module's row (Inventory while you're in it): near-black text, icon and chevron, unraised (2026-11-12). */
const OPEN = 'text-[#0A0A0A] [&>svg:first-child]:text-[#0A0A0A]';
/* Words that fade while the sidebar folds (see Sidebar's `shut`). */
const FADE = 'transition-opacity duration-150 ease-out group-data-[closing=true]/side:opacity-0';

function Sidebar({ visible, active, collapsed: target, onToggle }: { visible: Module[]; active: Module; collapsed: boolean; onToggle: () => void }) {
  const counts = useNavCounts();
  /* Opening switches to the full layout at once and the width grows over it, so the labels sweep in. Closing plays that
     backwards: the full layout stays while the width shrinks over it, and the icon-only layout takes over at the end. */
  const [folded, setFolded] = useState(target);
  /* `shut` drives the fades (2026-11-28): labels fade and an open module's pages fold their height on the same 200ms as
     the width, so nothing jumps when the icon-only layout takes over. Opening paints one frame shut, then lets go, so
     they fade and unfold in rather than popping. Icons, the toggle and the photo sit at x=32 in both layouts. */
  const [shut, setShut] = useState(target);
  useLayoutEffect(() => {
    if (!target) {
      setFolded(false);
      let b = 0; const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setShut(false)); });
      return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
    }
    setShut(true);
    const t = window.setTimeout(() => setFolded(true), 200);
    return () => window.clearTimeout(t);
  }, [target]);
  /* The rows and the profile keep their full width while the edge moves, so it clips them; nothing re-truncates mid-way. */
  const collapsed = folded;
  /* One module open at a time: arriving in a module (by picking one of its pages) closes the rest, peeks included. */
  useLayoutEffect(() => { useNavOpen.getState().arrive(active.id); }, [active.id]);
  const top = visible.filter((m) => m.group === 'top');
  const mods = visible.filter((m) => m.group === 'modules');
  const system = visible.filter((m) => m.group === 'bottom');
  const row = (m: Module) => <ModuleRow key={m.id} m={m} on={m.id === active.id} counts={counts} collapsed={collapsed} chevron />;
  return (
    <TooltipProvider delayDuration={300}>
      <aside aria-label="Main" data-closing={shut ? 'true' : undefined} className={cx('group/side shrink-0 h-full flex flex-col overflow-hidden bg-[#FAFAFA] border-r border-[#E5E5E5] transition-[width] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)]', target ? 'w-16' : 'w-64')}>
        {/* Header (Figma 3884:39272): 56px, 16/12 sides, logo + org name + chevron, the collapse square on the right. */}
        <div className="h-14 shrink-0 flex items-center gap-2 pl-4 pr-[18px] border-b border-[#E5E5E5]">
          {!collapsed && (
            /* One organisation on this account, so the name is a plain label: no switcher chevron (2026-11-13). */
            <div className={cx('flex items-center gap-2 min-w-0', FADE)}>
              <OrgLogo size={26} />
              <span className="text-sm leading-5 font-semibold text-[#0A0A0A] whitespace-nowrap overflow-hidden">Durham Residences</span>
            </div>
          )}
          <button type="button" aria-label={target ? 'Show sidebar' : 'Hide sidebar'} title="Toggle sidebar (⌘.)" onClick={onToggle}
            className={cx('size-7 shrink-0 rounded-md border border-[#E5E5E5] bg-white text-[#404040] hover:bg-[#F5F5F5] flex items-center justify-center ml-auto')}>
            <SidebarSimple size={16} strokeWidth={1.5} absoluteStrokeWidth className={cx('transition-transform duration-200', target && '-scale-x-100')} />
          </button>
        </div>
        {/* Grouped nav (Figma 3892:45822): 8/16 padding, 36px rows packed with no gap. Home and Reports, a divider, the
            modules (chevrons), another divider, then Organisation and Settings. Search lives in the page header. */}
        <nav aria-label="Modules" className={cx('flex-1 min-h-0 shrink-0 overflow-y-auto overflow-x-hidden flex flex-col py-2', collapsed ? 'w-16 px-3' : 'w-64 pl-[15px] pr-4')}>
          {top.map(row)}
          {top.length > 0 && mods.length > 0 && <NavDivider />}
          {mods.map(row)}
          {system.length > 0 && <><NavDivider />{system.map(row)}</>}
        </nav>
        <UserMenu collapsed={collapsed} />
      </aside>
    </TooltipProvider>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="h-5 px-1.5 rounded border border-[#E5E5E5] bg-white font-mono text-xs leading-4 font-medium uppercase tracking-[0.48px] text-[#737373] flex items-center">{children}</kbd>;
}

/* Which module's flyout is showing on the folded sidebar: one at a time. Leaving closes it after a short beat, so the
   pointer can cross the gap from the icon to the flyout. */
const useFly = create<{ id: string | null }>(() => ({ id: null }));
let flyTimer = 0;
const fly = {
  show: (id: string) => { window.clearTimeout(flyTimer); useFly.setState({ id }); },
  hide: (ms = 120) => { window.clearTimeout(flyTimer); if (ms) flyTimer = window.setTimeout(() => useFly.setState({ id: null }), ms); else useFly.setState({ id: null }); },
};

/** Every page of a module, flattened with its section labels, for the collapsed sidebar's flyout. */
function Flyout({ m, counts }: { m: Module; counts: NavCounts }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-[200px]">
      <div className="h-7 px-2 flex items-center text-xs leading-4 font-medium uppercase tracking-[0.48px] font-mono text-[#737373]">{m.label}</div>
      {m.sections.filter((s) => !s.pinned).map((s, i) => (
        <Fragment key={i}>
          {s.label && i > 0 && <div className="h-6 mt-1 px-2 flex items-center text-xs leading-4 text-[#737373]">{s.label}</div>}
          {s.items.filter((it) => !it.soon).map((it) => {
            const PI = it.icon; const c = it.count?.(counts);
            return (
              <NavLink key={it.to} to={it.to} end onClick={() => usePins.getState().go(it.to, null)}
                className={({ isActive }) => cx('h-8 px-2 flex items-center gap-2 rounded-md text-sm leading-5 outline-none hover:bg-[#F5F5F5] focus-visible:ring-2 focus-visible:ring-ring', isActive ? 'text-[#2563EB] font-medium [&>svg]:text-[#2563EB]' : 'text-[#3F404D]')}>
                <PI size={16} strokeWidth={1.5} absoluteStrokeWidth className="shrink-0" />
                <span className="flex-1 truncate">{it.label}</span>
                {c !== undefined && c > 0 && <span className={cx('font-mono text-xs tabular-nums', it.alert ? 'text-[#DC2626]' : 'text-[#737373]')}>{c}</span>}
              </NavLink>
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}

/** A module row (Figma 3924:50640). A module with pages opens or closes its list in place and never changes the page;
    only a page row under it navigates. One module is open at a time, plus at most one you opened to look (data/navOpen); a closed one
    shows its rolled-up count. ← / → close and open from the keyboard; ⌥-click on the chevron closes all the others. */
function ModuleRow({ m, on, counts, collapsed, chevron }: { m: Module; on: boolean; counts: NavCounts; collapsed: boolean; /** Every module with pages shows a chevron, Home and Reports included. */ chevron: boolean }) {
  const I = m.icon;
  const single = m.sections.every((s) => s.items.length <= 1 && !s.pinned);
  const isOpen = useNavOpen((s) => s.open.includes(m.id));
  const flyId = useFly((s) => s.id);
  if (collapsed) {
    const glyph = (<>
      <I size={16} strokeWidth={1.5} absoluteStrokeWidth />
      {m.locked && <span className="absolute right-1 bottom-0.5 size-3.5 rounded-full bg-white border border-[#E5E5E5] flex items-center justify-center"><Lock size={8} className="text-[#737373]" /></span>}
    </>);
    /* While its flyout is open the icon holds its hover nudge, so moving onto the card doesn't slide it back (2026-11-28). */
    const cls = cx(ROW, 'relative h-9 shrink-0 justify-center px-2', on ? RAISED : IDLE, !on && flyId === m.id && 'translate-x-0.5 scale-[1.02]');
    /* Clicking an icon goes to the module's first page and leaves the sidebar folded (2026-11-25: "clicking on the
       top level icon on the closed sidebar should not open the sidebar"); the hover flyout picks any other page. */
    const link = <NavLink to={m.home} aria-label={m.label} onClick={() => { usePins.getState().go(m.home, null); fly.hide(0); }} className={cls}>{glyph}</NavLink>;
    if (single || m.locked) return (
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>{m.label}{m.locked && <span className="text-gray-400"> · locked</span>}</TooltipContent>
      </Tooltip>
    );
    /* The flyout follows the pointer: entering an icon shows that module's pages at once and drops any other.
       (Radix's own hover logic keeps a tooltip open while the pointer heads towards it; the flyouts are tall, so
       moving down the icons stayed inside that zone and Properties never gave way to Allocations.) */
    return (
      <Tooltip open={flyId === m.id} disableHoverableContent>
        <TooltipTrigger asChild onPointerEnter={() => fly.show(m.id)} onPointerLeave={() => fly.hide()} onFocus={() => fly.show(m.id)} onBlur={() => fly.hide()}>{link}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={10} align="start" onPointerEnter={() => fly.show(m.id)} onPointerLeave={() => fly.hide()} onClick={() => fly.hide(0)}
          className="bg-white text-[#0A0A0A] border border-[#E5E5E5] rounded-xl p-1.5 whitespace-normal font-normal shadow-[0_8px_24px_-6px_rgba(17,24,39,0.16)]"><Flyout m={m} counts={counts} /></TooltipContent>
      </Tooltip>
    );
  }
  const flat = on && single;
  /* A single-page row (My tasks) carries its page's count. Module rows carry no total: counts live on their pages (Maintenance etc.). */
  const n = single ? m.sections[0]?.items[0]?.count?.(counts) : undefined;
  const toggle = (e: { altKey: boolean }) => {
    const st = useNavOpen.getState();
    if (e.altKey) st.only(m.id); else st.set(m.id, !isOpen);
  };
  const keys = (e: ReactKeyboardEvent) => {
    if (single) return;
    if (e.key === 'ArrowRight' && !isOpen) { e.preventDefault(); useNavOpen.getState().set(m.id, true); }
    if (e.key === 'ArrowLeft' && isOpen) { e.preventDefault(); useNavOpen.getState().set(m.id, false); }
  };
  const hasChev = !single && chevron;
  /* Module rows swap their icon for the chevron on hover or keyboard focus (2026-11-23): right when closed, turned down
     when open. No chevron at the row's right end. */
  const label = (<>
    {hasChev ? (
      <span className="relative size-4 shrink-0">
        <I size={16} strokeWidth={1.5} absoluteStrokeWidth className="absolute inset-0 transition-opacity duration-100 group-hover/mod:opacity-0 group-focus-visible/mod:opacity-0" />
        <ChevronRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden
          className={cx('absolute inset-0 text-[#525252] opacity-0 transition-[opacity,transform] duration-150 group-hover/mod:opacity-100 group-focus-visible/mod:opacity-100', isOpen && 'rotate-90')} />
      </span>
    ) : <I size={16} strokeWidth={1.5} absoluteStrokeWidth className="shrink-0" />}
    <span className={cx('flex-1 truncate', FADE)}>{m.label}</span>
    {n !== undefined && n > 0 && <span className={cx('font-mono text-xs font-normal tabular-nums text-[#737373]', FADE)}>{n}</span>}
    {m.locked && <Lock size={14} strokeWidth={1.5} absoluteStrokeWidth className={cx('text-[#737373]', FADE)} />}
  </>);
  /* A single page (Overview, My tasks, Activity) is a link. A module with pages has no page of its own, so its row
     only opens or closes the list under it (2026-11-13): the page changes once you pick one of its pages. */
  if (single) {
    return (
      <NavLink to={m.home} onClick={() => usePins.getState().go(m.home, null)} aria-current={on ? 'true' : undefined}
        className={cx(ROW, 'h-9 shrink-0 px-2 font-medium', flat ? RAISED : IDLE)}>{label}</NavLink>
    );
  }
  return (
    <>
      <button type="button" onClick={toggle} onKeyDown={keys} aria-expanded={isOpen} title="⌥-click to close the others"
        className={cx(ROW, 'group/mod h-9 shrink-0 px-2 font-medium text-left', on || isOpen ? OPEN : IDLE)}>
        {label}
      </button>
      {isOpen && <ModulePages mod={m} counts={counts} />}
    </>
  );
}

/** An open module's pages, on a guide line under its row (lined up with the module icon). */
function ModulePages({ mod, counts }: { mod: Module; counts: NavCounts }) {
  return (
    /* Folds its height (and fades) with the sidebar's width, so the rows below slide up instead of jumping (2026-11-28). */
    <div className="shrink-0 grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] group-data-[closing=true]/side:grid-rows-[0fr] group-data-[closing=true]/side:opacity-0">
    {/* 4px of room each side so the clip (needed for the fold) never shaves a row's border or shadow while it animates. */}
    <div className="min-h-0 overflow-hidden -mx-1 px-1">
    {/* Figma "Sub · Inventory": 24px indent, 2px top / 6px bottom, 2px gap; the 1px #E5E5E5 rail sits 15px in, under the module icon. */}
    <div className="relative pl-6 pt-0.5 pb-1.5 flex flex-col gap-0.5 before:absolute before:left-[15px] before:top-0.5 before:bottom-1.5 before:w-px before:bg-[#E5E5E5]">
      {mod.sections.map((s, i) => s.pinned ? <PinnedSection key={i} counts={counts} /> : (
        <Fragment key={i}>
          {s.label && <div className="h-7 mt-1 px-2 flex items-center text-xs leading-4 font-medium uppercase text-[#737373]">{s.label}</div>}
          {s.items.map((it) => <PanelRow key={it.label} it={it} count={it.count?.(counts)} locked={mod.locked} mode="module" />)}
        </Fragment>
      ))}
      {mod.locked && (
        <div className="mt-2 rounded-lg border border-[#E5E5E5] bg-white p-4">
          <div className="text-sm font-semibold text-[#171717]">Not in your plan</div>
          <div className="text-xs text-[#737373] mt-1">Listing site (LMS) lets you publish your properties on your own website.</div>
        </div>
      )}
    </div>
    </div>
    </div>
  );
}

/** A small icon button that appears on the right of a row when you hover it. */
function RowAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={label} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
          className="absolute right-1.5 top-1.5 size-6 rounded-md flex items-center justify-center text-[#A3A3A3] hover:text-ink hover:bg-black/[0.05] opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={6}>{label}</TooltipContent>
    </Tooltip>
  );
}

function pinToggle(it: NavItem) {
  const { pins, pin, unpin } = usePins.getState();
  const at = pins.indexOf(it.to);
  if (at >= 0) {
    unpin(it.to);
    toast(`Unpinned ${it.label}`, { duration: 6000, action: { label: 'Undo', onClick: () => usePins.getState().pin(it.to, at) } });
  } else {
    pin(it.to);
    toast.success(`Pinned ${it.label} to Home`);
  }
}

/** Every module row target, so a row without ?tab can tell when a sibling row owns the current tab. */
const ALL_TO = modules.flatMap((m) => m.sections.flatMap((s) => s.items.map((i) => i.to)));

/* mode: 'plain' = Home's own pages; 'module' = a module page; 'pinned' = a row in Home's Pinned list, with unpin on hover. */
function PanelRow({ it, count, locked, mode }: { it: NavItem; count?: number; locked?: boolean; mode: 'plain' | 'module' | 'pinned' }) {
  const { pathname: route, search } = useLocation();
  const pathname = useNavPath(route);
  const href = useNavHref(route, search);
  const disabled = !!(it.soon || locked);
  const on = !disabled && (mode === 'pinned' ? within(it.to, pathname) : isCurrent(it.to, href, ALL_TO));
  const action = !disabled && mode === 'pinned';
  /* A page's views open under its row, only while the page is open. */
  const open = !disabled && !!it.sub && within(it.to, pathname);
  const counts = useNavCounts();
  const PI = it.icon;
  const inner = (
    <>
      {/* Page rows carry their own outline icon (Figma 3892:45822); Home's pinned list stays text-only. */}
      {mode === 'module' && <PI size={16} strokeWidth={1.5} absoluteStrokeWidth className="shrink-0" />}
      <span className="flex-1 truncate">{it.label}</span>
      {it.soon && <Pill tone="purple">Soon</Pill>}
      {!open && count !== undefined && count > 0 && (() => {
        const badge = <span className={cx('font-mono text-xs font-normal tabular-nums', action && 'group-hover/row:invisible group-focus-within/row:invisible', it.alert ? 'text-[#DC2626]' : 'text-[#737373]')}>{count}</span>;
        return it.countTip ? <Tooltip><TooltipTrigger asChild>{badge}</TooltipTrigger><TooltipContent side="right">{it.countTip}</TooltipContent></Tooltip> : badge;
      })()}
      {/* A page with views (Listings: Owner, Partners) gets the module rows' chevron: right when closed, down when open. */}
      {it.sub && !disabled && (open
        ? <ChevronDown size={16} strokeWidth={1.5} absoluteStrokeWidth className="shrink-0 text-[#A3A3A3]" />
        : <ChevronRight size={16} strokeWidth={1.5} absoluteStrokeWidth className="shrink-0 text-[#A3A3A3]" />)}
    </>
  );
  const tabNow = new URLSearchParams(href.split('?')[1] ?? '').get('tab');
  const rowSel = on && (!open || (!!it.landing && !tabNow));
  /* Sub rows (3884:43935): 32px, 6/8 padding, Geist Regular 14 #3F404D; the selected one is the raised white row. */
  const cls = cx(ROW, 'h-8 shrink-0 px-2', rowSel ? RAISED : on ? 'text-[#0A0A0A] font-medium' : IDLE_SUB, disabled && 'opacity-60 cursor-default hover:translate-x-0 hover:scale-100');
  if (disabled) return <div className={cls} aria-disabled>{inner}</div>;
  const curTab = tabNow ?? (it.landing ? undefined : it.sub?.[0].tab);
  return (
    <>
      <div className="relative group/row">
        <NavLink to={it.to} end draggable={false} className={cls} onClick={() => usePins.getState().go(it.to, mode === 'pinned' ? it.to : null)}>{inner}</NavLink>
        {mode === 'pinned' && <RowAction label="Unpin" onClick={() => pinToggle(it)}><PinOff size={14} /></RowAction>}
      </div>
      {open && (
        /* A page's views: the rail sits under the page icon (15px in), their labels line up with the page label. */
        <div className="relative ml-[15px] pl-[9px] flex flex-col gap-0.5 before:absolute before:left-0 before:top-0 before:bottom-1 before:w-px before:bg-[#E5E5E5]">
          {it.sub!.map((v) => {
            const to = `${it.to}?tab=${encodeURIComponent(v.tab)}`;
            const sel = curTab === v.tab;
            const n = v.count?.(counts);
            return (
              <NavLink key={v.tab} to={to} draggable={false} aria-current={sel ? 'page' : undefined} onClick={() => usePins.getState().go(to, mode === 'pinned' ? it.to : null)}
                className={cx(ROW, 'h-8 px-2', sel ? RAISED : IDLE_SUB)}>
                <span className="flex-1 truncate">{v.label}</span>
                {n !== undefined && n > 0 && <span className="font-mono text-xs font-normal tabular-nums text-[#737373]">{n}</span>}
              </NavLink>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Home's Pinned list: drag (or Alt+↑/↓) to reorder, hover to unpin, + to pin any page. */
function PinnedSection({ counts }: { counts: NavCounts }) {
  const role = useDb((s) => s.role);
  const { pins, move } = usePins();
  const pages = pins.map((to) => pinnable.find((p) => p.to === to)).filter((p): p is (typeof pinnable)[number] => !!p && p.roles.includes(role));
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);

  const over = (e: DragEvent, i: number) => {
    if (!drag) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const at = e.clientY < r.top + r.height / 2 ? i : i + 1;
    if (at !== drag.over) setDrag({ ...drag, over: at });
  };
  const drop = () => {
    if (drag && drag.over !== drag.from && drag.over !== drag.from + 1) {
      move(pins.indexOf(pages[drag.from].to), drag.over < pages.length ? pins.indexOf(pages[drag.over].to) : pins.length);
    }
    setDrag(null);
  };
  const keys = (e: ReactKeyboardEvent, i: number) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const j = e.key === 'ArrowUp' ? i - 1 : i + 2;
    if (j < 0 || j > pages.length) return;
    const to = pages[i].to;
    move(pins.indexOf(to), j < pages.length ? pins.indexOf(pages[j].to) : pins.length);
    requestAnimationFrame(() => (document.querySelector(`[data-pin="${to}"] a`) as HTMLElement | null)?.focus());
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="h-7 mt-1 pl-2 pr-1 flex items-center justify-between text-xs leading-4 font-medium uppercase text-[#737373]">
        Pinned
        <PinPicker />
      </div>
      {pages.length === 0 && (
        <div className="rounded-lg border border-dashed border-[#D4D4D4] px-3 py-2.5 text-xs leading-4 text-[#737373]">
          Pin the pages you open most. Use + to add one.
        </div>
      )}
      <div className="flex flex-col gap-1" onDragOver={(e) => drag && e.preventDefault()} onDrop={drop}>
        {pages.map((p, i) => (
          <div key={p.to} data-pin={p.to} draggable
            onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.label); setDrag({ from: i, over: i }); }}
            onDragOver={(e) => over(e, i)} onDragEnd={() => setDrag(null)} onKeyDown={(e) => keys(e, i)}
            className={cx('relative', drag?.from === i && 'opacity-40')}>
            {drag && drag.over === i && drag.over !== drag.from && drag.over !== drag.from + 1 && <span className="absolute -top-[3px] left-2 right-2 h-0.5 rounded-full bg-primary" />}
            {drag && i === pages.length - 1 && drag.over === pages.length && drag.from !== i && <span className="absolute -bottom-[3px] left-2 right-2 h-0.5 rounded-full bg-primary" />}
            <PanelRow it={p} count={p.count?.(counts)} mode="pinned" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** "+" in the Pinned header: a searchable list of every page; picking one pins or unpins it. */
function PinPicker() {
  const role = useDb((s) => s.role);
  const pins = usePins((s) => s.pins);
  const pages = pinnable.filter((p) => p.roles.includes(role));
  const groups = [...new Set(pages.map((p) => p.module))];
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger aria-label="Pin a page" className="size-5 rounded flex items-center justify-center text-[#A3A3A3] hover:text-ink hover:bg-black/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Plus size={14} />
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={6}>Pin a page</TooltipContent>
      </Tooltip>
      <PopoverContent side="right" align="start" sideOffset={10} className="w-64 p-0">
        <Command loop>
          <CommandInput placeholder="Pin a page…" />
          <CommandList className="max-h-72 p-1">
            <CommandEmpty className="py-6 text-center text-sm text-gray-500">No page matches</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup key={g} heading={g} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-1.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-gray-500">
                {pages.filter((p) => p.module === g).map((p) => {
                  const I = p.icon;
                  const on = pins.includes(p.to);
                  return (
                    <CommandItem key={p.to} value={`${g} ${p.label}`} onSelect={() => pinToggle(p)} className="gap-2.5 data-[selected=true]:bg-[#F5F5F5]">
                      <I size={16} className="text-gray-500" /><span className="flex-1 truncate">{p.label}</span>
                      {on && <CheckIcon size={14} className="text-primary" />}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** A Connect profile-menu row: 20px, no padding or hover fill; the text and icon darken when highlighted. */
const MENU_ROW = 'h-5 p-0 gap-2 rounded-none cursor-pointer text-sm leading-5 text-[#404040] focus:bg-transparent focus:text-[#0A0A0A] [&>svg]:text-[#404040] focus:[&>svg]:text-[#0A0A0A]';
/** The profile in the sidebar footer (68px, Connect): r10 photo, name, light email, up/down chevrons. Opens the account menu. */
const THEME_MODES: { id: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon },
  { id: 'system', label: 'System', Icon: Monitor },
];

function UserMenu({ collapsed = false, rail }: { collapsed?: boolean; /** v2: just the photo, at the foot of the rail; the menu opens to its right. */ rail?: boolean }) {
  const { role, setRole, reset } = useDb();
  const nav = useNavigate();
  const roles: { id: Role; label: string; sub: string }[] = useMemo(() => [
    { id: 'admin', label: 'Super admin', sub: 'Every module' },
    { id: 'offcampus', label: 'Off-campus reviewer', sub: 'Home, Off-campus and Settings only' },
  ], []);
  /* Sign out: cover the app ("Signing you out…"), confirm it, then land on the sign-in page, which now says Welcome back. */
  const me = useAuth((s) => s.remembered) ?? { name: 'Arjun Mehta', email: 'arjun.mehta@durham.ac.uk' };
  const [leaving, setLeaving] = useState<'pending' | 'done'>();
  const { mode, setMode } = useTheme();
  const { accent, setAccent } = useAccent();
  const { on: emptyOn, setOn: setEmpty } = useEmpty();
  const { version, setVersion } = useShellVersion();
  const signOut = () => {
    setLeaving('pending');
    setTimeout(() => setLeaving('done'), 900);
    setTimeout(() => { useAuth.getState().signOut(); nav('/login', { replace: true }); }, 1800);
  };
  return (
    <>
    <DropdownMenu modal={false}>
      {/* Profile (3884:39336): 59px so its line meets the page footer's; 16px sides, 10px gap, round photo. */}
      <DropdownMenuTrigger aria-label="Account" className={rail ? 'size-9 shrink-0 rounded-full flex items-center justify-center outline-none transition-transform duration-200 hover:scale-[1.06] focus-visible:ring-2 focus-visible:ring-ring' : cx('h-[59px] shrink-0 border-t border-[#E5E5E5] flex items-center gap-2.5 px-4 outline-none transition-colors duration-150 hover:bg-black/[0.02] data-[state=open]:bg-[#F4F4F5] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring text-left', collapsed ? 'w-16 justify-center px-0' : 'w-64')}>
        <PersonPhoto name={me.name} size={32} />
        {!collapsed && !rail && <>
          <span className={cx('flex-1 min-w-0', FADE)}><span className="block text-sm leading-5 font-medium text-[#0A0A0A] truncate">{me.name}</span><span className="block text-xs leading-4 font-light text-[#737373] truncate">{me.email}</span></span>
          <ChevronsUpDown size={16} strokeWidth={1.5} absoluteStrokeWidth className={cx('text-[#404040] shrink-0', FADE)} />
        </>}
      </DropdownMenuTrigger>
      {/* Connect profile menu (Amber Connect 2.0, 3095:20192): 240px, r10, #E5E5E5 edge, two soft drops. A #F5F5F5 band
          (12px padding, 9px gap, r10 photo, 14px medium name, 12px light email), then a 16px body: groups 16px apart split by
          #E5E5E5 rules, 20px rows 14px apart, each a 16px icon, 8px gap and 14px regular #404040 text. */}
      <DropdownMenuContent side="top" align="start" sideOffset={8} alignOffset={rail ? 0 : 8} className="w-60 p-0 overflow-hidden rounded-[10px] border-[#E5E5E5] shadow-[0_2px_4px_rgba(0,0,0,0.1),0_4px_6px_rgba(0,0,0,0.1)]">
        <DropdownMenuLabel className="p-3 font-normal bg-[#F5F5F5] border-b border-[#E5E5E5] flex items-center gap-[9px]">
          <PersonPhoto name={me.name} size={32} square />
          <span className="min-w-0"><span className="block text-sm leading-5 font-medium text-[#404040] truncate">{me.name}</span><span className="block text-xs leading-4 font-light text-[#404040] truncate">{me.email}</span></span>
        </DropdownMenuLabel>
        <div className="p-4 flex flex-col gap-4">
          {/* Profile (Connect "Account details" row): opens your profile page. */}
          <DropdownMenuItem className={MENU_ROW} onSelect={() => nav('/profile')}>
            <UserCircle size={16} strokeWidth={1.5} />Profile
          </DropdownMenuItem>
          <DropdownMenuSeparator className="m-0 bg-[#E5E5E5]" />
          <div className="flex flex-col gap-[14px]">
            <DropdownMenuLabel className="p-0 font-mono uppercase text-xs leading-4 font-medium tracking-[0.48px] text-[#737373]">View as (demo)</DropdownMenuLabel>
            {roles.map((r) => (
              <DropdownMenuItem key={r.id} title={r.sub} className={MENU_ROW}
                onSelect={() => { setRole(r.id); nav('/'); toast.success(`Viewing as ${r.label}`); }}>
                <span className="size-4 shrink-0 flex items-center justify-center">{role === r.id && <CheckIcon size={16} weight="bold" className="text-primary" />}</span>
                <span className="flex-1 truncate">{r.label}</span>
              </DropdownMenuItem>
            ))}
          </div>
          <DropdownMenuSeparator className="m-0 bg-[#E5E5E5]" />
          {/* Demo: which navigation shell to show. A segmented track (white raised current tab); stays open so the shell changes behind it. */}
          <div className="h-5 flex items-center gap-2 text-sm leading-5 text-[#404040]">
            <SidebarSimple size={16} strokeWidth={1.5} /><span className="flex-1">Sidebar</span>
            <div role="group" aria-label="Sidebar version" className="flex gap-0.5 p-0.5 rounded-lg bg-[#F5F5F5]">
              {SHELL_VERSIONS.map((v) => (
                <DropdownMenuItem key={v} aria-pressed={version === v} onSelect={(e) => { e.preventDefault(); setVersion(v); }}
                  className={cx('h-6 px-2 rounded-md cursor-pointer font-mono text-xs leading-4 font-medium uppercase tracking-[0.48px] focus:bg-transparent', version === v ? 'bg-white text-[#0A0A0A] shadow-[0_1px_2px_rgba(0,0,0,0.08)] focus:bg-white' : 'text-[#737373] focus:text-[#0A0A0A]')}>
                  {v}
                </DropdownMenuItem>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-[14px]">
            {/* Theme: light / dark / system as an icon segmented track (white raised current tab). Stays open, so the app
                changes behind it. */}
            <div className="h-5 flex items-center gap-2 text-sm leading-5 text-[#404040]">
              <PaletteIcon size={16} strokeWidth={1.5} /><span className="flex-1">Theme</span>
              <div role="group" aria-label="Theme" className="flex gap-0.5 p-0.5 rounded-lg bg-[#F5F5F5]">
                {THEME_MODES.map(({ id, label, Icon }) => (
                  <DropdownMenuItem key={id} aria-label={label} title={label} aria-pressed={mode === id} onSelect={(e) => { e.preventDefault(); setMode(id); }}
                    className={cx('h-6 w-7 p-0 justify-center rounded-md cursor-pointer focus:bg-transparent', mode === id ? 'bg-white text-[#0A0A0A] shadow-[0_1px_2px_rgba(0,0,0,0.08)] focus:bg-white' : 'text-[#737373] focus:text-[#0A0A0A]')}>
                    <Icon size={16} strokeWidth={1.5} />
                  </DropdownMenuItem>
                ))}
              </div>
            </div>
            {/* Theme colour: the brand accent, as five swatches; the picked one has a ring. Stays open so the app recolours behind it. */}
            <div className="h-5 flex items-center gap-2 text-sm leading-5 text-[#404040]">
              <span aria-hidden className="size-4 shrink-0 rounded-full" style={{ background: ACCENTS.find((a) => a.id === accent)?.swatch }} /><span className="flex-1">Colour</span>
              <div role="group" aria-label="Theme colour" className="flex items-center gap-1">
                {ACCENTS.map((a) => (
                  <DropdownMenuItem key={a.id} aria-label={a.label} title={a.label} aria-pressed={accent === a.id} onSelect={(e) => { e.preventDefault(); setAccent(a.id); }}
                    className={cx('size-5 p-0 justify-center rounded-full cursor-pointer focus:bg-transparent ring-offset-1 ring-offset-white', accent === a.id ? 'ring-2' : 'hover:ring-1')}
                    style={{ ['--tw-ring-color' as string]: a.swatch }}>
                    <span className="size-3.5 rounded-full" style={{ background: a.swatch }} />
                  </DropdownMenuItem>
                ))}
              </div>
            </div>
            {/* Demo: every list goes empty so its first-run state shows. Off brings the data back. */}
            <DropdownMenuItem className={MENU_ROW} onSelect={(e) => { e.preventDefault(); setEmpty(!emptyOn); }}>
              <Tray size={16} strokeWidth={1.5} /><span className="flex-1">Empty states</span>
              <Switch checked={emptyOn} tabIndex={-1} aria-hidden className="pointer-events-none" />
            </DropdownMenuItem>
            <DropdownMenuItem className={MENU_ROW} onSelect={() => { reset(); nav('/'); toast.success('Demo data reset'); }}>
              <ArrowCounterClockwise size={16} strokeWidth={1.5} />Reset demo data
            </DropdownMenuItem>
          </div>
          <DropdownMenuSeparator className="m-0 bg-[#E5E5E5]" />
          <DropdownMenuItem className={cx(MENU_ROW, 'text-[#DC2626] focus:text-[#B91C1C] [&>svg]:text-[#DC2626]')} onSelect={signOut}>
            <SignOut size={16} strokeWidth={1.5} />Sign out
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
    {leaving && <SigningOut name={me.name} done={leaving === 'done'} />}
    </>
  );
}
