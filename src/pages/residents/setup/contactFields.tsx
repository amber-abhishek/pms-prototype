import { useId, useState, type ReactNode } from 'react';
import { ChevronsUpDown, Check as CheckIcon } from '../../../components/icons';
import { Dropdown, Input, cx, showSelected } from '../../../components/ui';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../../components/shadcn/dropdown-menu';

/* Phone (country code + number) and opening hours (days + times). Both read and write the plain text the store
   already holds, so lists and saved desks keep working: "0191 334 5600", "+353 1 234 5678", "Mon–Fri 09:00–17:00". */

/** Same look as Field, for a row that holds more than one control. */
function Row({ label, htmlFor, error, errorId, children }: { label: string; htmlFor?: string; error?: string; errorId?: string; children: ReactNode }) {
  const id = useId();
  const cls = 'block text-sm leading-5 font-normal text-[#525252] mb-1.5';
  return (
    <div role={htmlFor ? undefined : 'group'} aria-labelledby={htmlFor ? undefined : id}>
      {htmlFor ? <label htmlFor={htmlFor} className={cls}>{label}</label> : <span id={id} className={cls}>{label}</span>}
      {children}
      {error && <span id={errorId} role="alert" className="block text-xs leading-4 text-[#C11F14] mt-1.5">{error}</span>}
    </div>
  );
}

/* ---------------- Phone ---------------- */
const HOME = '+44';
const COUNTRIES: [string, string][] = [
  ['United Kingdom', HOME], ['Australia', '+61'], ['Belgium', '+32'], ['China', '+86'], ['France', '+33'], ['Germany', '+49'],
  ['Hong Kong', '+852'], ['India', '+91'], ['Ireland', '+353'], ['Italy', '+39'], ['Malaysia', '+60'], ['Netherlands', '+31'],
  ['New Zealand', '+64'], ['Nigeria', '+234'], ['Pakistan', '+92'], ['Portugal', '+351'], ['Singapore', '+65'], ['Spain', '+34'],
  ['United Arab Emirates', '+971'], ['United States, Canada', '+1'],
];
const CODES = COUNTRIES.map(([, c]) => c).sort((a, b) => b.length - a.length);
/** The 0 dialled inside a country is dropped after its code. Italian numbers keep theirs. */
const dropZero = (code: string, n: string) => (code === '+39' ? n : n.replace(/^\s*\(?0\)?\s*/, ''));

const parsePhone = (v: string): { code: string; num: string } => {
  const t = v.trim();
  const code = t.startsWith('+') ? CODES.find((c) => t.startsWith(c)) : HOME;
  /* A code that isn't in the list stays in the number, so nothing is lost. */
  return code ? { code, num: dropZero(code, t.startsWith('+') ? t.slice(code.length).trim() : t) } : { code: HOME, num: t };
};
const formatPhone = (code: string, num: string): string => {
  const n = num.trim();
  if (!n || n.startsWith('+')) return n;
  const rest = dropZero(code, n);
  return code === HOME ? `0${rest}` : `${code} ${rest}`;
};
export const looksLikePhone = (v: string) => { const n = v.replace(/\D/g, '').length; return n >= 7 && n <= 15; };

export function PhoneField({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const id = useId();
  const [p, setP] = useState(() => parsePhone(value));
  const put = (next: { code: string; num: string }) => { setP(next); onChange(formatPhone(next.code, next.num)); };
  const country = COUNTRIES.find(([, c]) => c === p.code)?.[0];
  return (
    <Row label={label} htmlFor={id} error={error} errorId={`${id}-error`}>
      <div className="flex">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger aria-label={`Country code: ${country} ${p.code}`}
            className="h-input w-[84px] shrink-0 flex items-center justify-between gap-1 rounded-l-lg border border-r-0 border-input bg-background pl-2.5 pr-2 text-sm text-[#0A0A0A] tabular-nums outline-none shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-gray-50 focus-visible:relative focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-primary/25 data-[state=open]:bg-gray-50">
            {p.code}<ChevronsUpDown size={14} className="text-gray-400 shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64 max-h-72">
            {COUNTRIES.map(([name, code]) => (
              <DropdownMenuItem key={code} ref={code === p.code ? showSelected : undefined} onSelect={() => put({ ...p, code })} className={cx('gap-2 [&>svg]:text-primary', code === p.code && 'font-medium')}>
                <span className="flex-1 min-w-0 truncate">{name}</span>
                <span className="text-[#737373] tabular-nums">{code}</span>
                <span className="w-3.5 shrink-0 text-primary">{code === p.code && <CheckIcon size={14} />}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Input id={id} type="tel" autoComplete="off" className="min-w-0 flex-1 rounded-l-none focus-visible:relative" value={p.num}
          aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : undefined} placeholder="e.g. 191 334 5000"
          onChange={(ev) => {
            const v = ev.target.value.replace(/[^\d\s()+-]/g, '');
            /* A pasted "+353 1…" picks its own country. */
            put(CODES.some((c) => v.trim().startsWith(c) && v.trim().length > c.length + 3) ? parsePhone(v) : { ...p, num: v });
          }}
          onBlur={() => setP((x) => ({ ...x, num: dropZero(x.code, x.num).trim() }))} />
      </div>
    </Row>
  );
}

/* ---------------- Opening hours ---------------- */
const DAYS = ['Every day', 'Mon–Fri', 'Mon–Sat', 'Sat–Sun'];
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const parseHours = (v: string) => {
  const m = /^(.+?),?\s+(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})$/.exec(v.trim());
  return m && DAYS.includes(m[1]) ? { days: m[1], from: m[2], to: m[3] } : null;
};
const formatHours = (days: string, from: string, to: string) => `${days}${days === 'Every day' ? ',' : ''} ${from}–${to}`;
/** Half-hour steps, plus the saved time when it falls between them. */
const timeOptions = (cur: string, keep: (t: string) => boolean) =>
  [...new Set([...TIMES, cur])].sort().filter((t) => keep(t) || t === cur).map((t) => ({ value: t, label: <span className="tabular-nums">{t}</span> }));

export function HoursField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const h = parseHours(value);
  /* Hours typed as free text before this field existed stay selectable until they are replaced. */
  const custom = !h && value.trim() ? value : null;
  const setFrom = (from: string) => {
    if (!h) return;
    onChange(formatHours(h.days, from, h.to > from ? h.to : TIMES.find((t) => t > from)!));
  };
  return (
    <Row label={label}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Dropdown ariaLabel="Days open" value={h?.days ?? custom ?? ''}
            options={[{ value: '', label: 'Not set' }, ...(custom ? [{ value: custom, label: custom }] : []), ...DAYS.map((x) => ({ value: x, label: x }))]}
            onChange={(x) => onChange(!x || x === custom ? x : formatHours(x, h?.from ?? '09:00', h?.to ?? '17:00'))} />
        </div>
        {h && <>
          <div className="w-24 shrink-0"><Dropdown ariaLabel="Opens at" value={h.from} options={timeOptions(h.from, (t) => t < '23:30')} onChange={setFrom} /></div>
          <span className="text-sm text-[#737373]">to</span>
          <div className="w-24 shrink-0"><Dropdown ariaLabel="Closes at" value={h.to} options={timeOptions(h.to, (t) => t > h.from)} onChange={(to) => onChange(formatHours(h.days, h.from, to))} /></div>
        </>}
      </div>
    </Row>
  );
}
