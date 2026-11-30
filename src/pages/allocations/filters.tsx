import { AirplaneLanding, Buildings, CalendarBlank, Clock, UserCircle, ShieldCheck, Wallet, Wheelchair, type Icon } from '../../components/icons';
import type { RuleField } from '../inventory/common';
import { FilterGroupButton } from '../inventory/viewFilter';
import { HALLS, hallFull, type App } from '../../data/allocations';

/* The application queue's filter (Flow 1): active filters first, each with ×, then every field grouped by where it comes from.
   Number fields take more than / less than / between; one-answer fields are a single choice; the rest tick several. */

export type FV = { op?: 'more' | 'less' | 'between' | 'eq'; n?: number; n2?: number; v?: string; vs?: string[] };
export type Filters = { vals: Record<string, FV>; order: string[] };
type Field = { id: string; label: string; group: 'Application' | 'Applicant' | 'Rooms'; kind: 'number' | 'single' | 'multi'; icon: Icon; options?: string[]; get?: (a: App) => string | string[]; search?: boolean; hint?: string };

export function fieldsFor(cycles: string[]): Field[] {
  return [
    { id: 'wait', label: 'Waiting time', group: 'Application', kind: 'number', icon: Clock },
    { id: 'year', label: 'Resident type', group: 'Application', kind: 'single', icon: UserCircle, options: ['New', 'Returning', 'Long stay'], get: (a) => a.year },
    { id: 'cycle', label: 'Term', group: 'Application', kind: 'single', icon: CalendarBlank, options: cycles, get: (a) => a.cycle },
    { id: 'fee', label: 'Fee status', group: 'Applicant', kind: 'single', icon: Wallet, options: ['Home', 'International'], get: (a) => a.fee },
    { id: 'guarantee', label: 'Guarantee', group: 'Applicant', kind: 'single', icon: ShieldCheck, options: ['Guaranteed', 'Not guaranteed'], get: (a) => (a.guarantee ? 'Guaranteed' : 'Not guaranteed') },
    { id: 'arrival', label: 'Arrival date', group: 'Applicant', kind: 'single', icon: AirplaneLanding, options: ['19 Sep 2027', '20 Sep 2027'], get: (a) => a.arrival },
    { id: 'halls', label: 'Property preference', group: 'Rooms', kind: 'multi', icon: Buildings, options: HALLS.map((h) => hallFull[h]), get: (a) => a.prefs.map((p) => hallFull[p[0]]), search: true },
    { id: 'reqs', label: 'Requirement', group: 'Rooms', kind: 'multi', icon: Wheelchair, options: ['Step-free access', 'Medication fridge', 'Year-round stay'], get: (a) => a.reqs.filter((r) => !a.toCheck?.includes(r)), hint: 'Only requirements Disability Support has verified' },
  ];
}

export function matches(a: App, f: Field, v: FV) {
  if (f.kind === 'number') {
    const n = v.n ?? 0;
    return v.op === 'less' ? a.waiting < n : v.op === 'eq' ? a.waiting === n : v.op === 'between' ? a.waiting >= n && a.waiting <= (v.n2 ?? n) : a.waiting > n;
  }
  const got = f.get!(a);
  if (f.kind === 'single') return got === v.v;
  const arr = Array.isArray(got) ? got : [got];
  return !(v.vs?.length) || v.vs.some((x) => arr.includes(x));
}
export function applyFilters(rows: App[], fs: Filters, fields: Field[], except?: string) {
  return rows.filter((a) => Object.entries(fs.vals).every(([k, v]) => k === except || matches(a, fields.find((f) => f.id === k)!, v)));
}
export function describe(f: Field, v: FV) {
  if (f.kind === 'number') return `Waiting ${v.op === 'less' ? 'less than' : v.op === 'eq' ? 'exactly' : v.op === 'between' ? `between ${v.n} and` : 'more than'} ${v.op === 'between' ? v.n2 : v.n} days`;
  if (f.kind === 'single') return `${f.label} is ${v.v}`;
  const vs = v.vs ?? [];
  return `${f.label} is ${vs.length > 2 ? `${vs[0]} +${vs.length - 1}` : vs.map((x) => x.replace(/ College$/, '')).join(', ')}`;
}

/* The Filter button is the Units one (2026-11-30): FilterGroupButton's compact menu, values in a flyout beside each row,
   Active filters with Clear all. These adapters turn the queue's saved filters into its rules and back, so the default
   term, filterToCycle and "remove the last filter" keep working. Waiting time is a number rule: more than, less than, is. */
const toRule = (f: Field, v: FV): string[] =>
  f.kind === 'number' ? [v.op === 'less' ? 'lt' : v.op === 'eq' ? 'eq' : 'gt', String(v.n ?? 0)] : f.kind === 'single' ? (v.v ? [v.v] : []) : v.vs ?? [];
const fromRule = (f: Field, r: string[]): FV =>
  f.kind === 'number' ? { op: r[0] === 'lt' ? 'less' : r[0] === 'eq' ? 'eq' : 'more', n: +(r[1] ?? 0) || 0 } : f.kind === 'single' ? { v: r[0] } : { vs: r };

export function FilterPanel({ rows, fs, setFs, fields }: { rows: App[]; fs: Filters; setFs: (f: Filters) => void; fields: Field[] }) {
  const rules: RuleField[] = fields.map((f) => {
    const others = applyFilters(rows, fs, fields, f.id);
    return {
      id: f.id, label: f.label, group: f.group, icon: f.icon, multi: f.kind === 'multi',
      ...(f.kind === 'number' ? { kind: 'number' as const, ops: ['gt', 'lt', 'eq'], unit: 'days', options: [] } : {
        options: (f.options ?? []).map((o) => ({ value: o, meta: others.filter((a) => matches(a, f, f.kind === 'single' ? { v: o } : { vs: [o] })).length })),
      }),
    };
  });
  const value = Object.fromEntries(fs.order.map((id) => [id, toRule(fields.find((f) => f.id === id)!, fs.vals[id])]));
  const onChange = (id: string, r: string[]) => {
    const f = fields.find((x) => x.id === id)!;
    const vals = { ...fs.vals };
    if (!r.length) { delete vals[id]; setFs({ vals, order: fs.order.filter((o) => o !== id) }); return; }
    vals[id] = fromRule(f, r);
    setFs({ vals, order: fs.order.includes(id) ? fs.order : [...fs.order, id] });
  };
  return <FilterGroupButton fields={rules} value={value} onChange={onChange} />;
}
