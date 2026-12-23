import { useState } from 'react';
import { CalendarBlank, CaretUpDown } from './icons';
import { Popover, PopoverContent, PopoverTrigger } from './shadcn/popover';
import { MonthCalendar, utc } from './DateRangePicker';
import { cx } from './ui';

/** A date and a time ("18:00"). Dates are UTC midnights, like the date-range filter. */
export type DateTime = { date: Date; time: string };

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Sat 26 Sep, 18:00" */
export const fmtDateTime = ({ date, time }: DateTime) => `${DAY[date.getUTCDay()]} ${date.getUTCDate()} ${MON[date.getUTCMonth()]}, ${time}`;
const addDays = (d: Date, n: number) => utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n);
const TIMES = ['09:00', '12:00', '13:00', '17:00', '18:00', '23:59'];

/** Date-and-time field in the app's input style. Opens quick picks (relative to `today`), the app's calendar, and a
 *  row of common times. Days before `today` can't be picked. */
export function DateTimeField({ value, onChange, today, invalid, ariaLabel }: { value: DateTime; onChange: (v: DateTime) => void; today: Date; invalid?: boolean; ariaLabel: string }) {
  const [open, setOpen] = useState(false);
  const quick: [string, DateTime][] = [
    ['End of today', { date: today, time: '23:59' }],
    ['Tomorrow evening', { date: addDays(today, 1), time: '18:00' }],
    ['In a week', { date: addDays(today, 7), time: value.time }],
    ['In two weeks', { date: addDays(today, 14), time: value.time }],
  ];
  const same = (a: DateTime, b: DateTime) => a.date.getTime() === b.date.getTime() && a.time === b.time;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={`${ariaLabel}: ${fmtDateTime(value)}`} aria-invalid={invalid || undefined}
        className={cx('h-input w-full min-w-0 flex items-center gap-2 rounded-lg border bg-background pl-2.5 pr-2 text-sm text-left text-[#0A0A0A] tabular-nums outline-none transition-[border-color,box-shadow] duration-150 hover:bg-gray-50',
          invalid ? 'border-[#C11F14]' : 'border-input', 'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 data-[state=open]:border-primary data-[state=open]:ring-2 data-[state=open]:ring-primary/25')}>
        <CalendarBlank size={14} className="shrink-0 text-[#737373]" />
        <span className="flex-1 truncate">{fmtDateTime(value)}</span>
        <CaretUpDown size={14} className="shrink-0 text-gray-400" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-auto p-0 overflow-hidden">
        <div className="flex">
          <div className="w-[160px] border-r border-[#E5E5E5] p-1.5 flex flex-col gap-0.5">
            {quick.map(([l, v]) => (
              <button key={l} type="button" onClick={() => { onChange(v); setOpen(false); }}
                className={cx('h-8 px-2.5 rounded-md text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring', same(v, value) ? 'bg-[#F5F5F5] font-medium text-[#0A0A0A]' : 'text-[#404040] hover:bg-[#F5F5F5]')}>{l}</button>
            ))}
          </div>
          <div>
            <MonthCalendar value={value.date} min={today} onPick={(d) => onChange({ ...value, date: d })} />
            <div className="border-t border-[#E5E5E5] px-3 py-2.5">
              <div className="font-mono text-[11px] leading-4 uppercase text-[#737373] mb-1.5">Time</div>
              <div className="grid grid-cols-3 gap-1">
                {TIMES.map((t) => (
                  <button key={t} type="button" aria-pressed={value.time === t} onClick={() => onChange({ ...value, time: t })}
                    className={cx('h-7 rounded-md text-sm tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring', value.time === t ? 'bg-[#2563EB] text-white font-medium' : 'text-[#0A0A0A] hover:bg-[#F5F5F5] border border-[#E5E5E5]')}>{t}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
