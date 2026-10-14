import { useMemo, useState } from 'react';
import { dayOfWeek, todayISODate, type ISODate } from 'shared';
import { DAY_SHORT } from '../../lib/dayNames';
import { Button } from '../ui';

interface MiniCalendarProps {
  weekendDays: number[];
  holidays: Set<ISODate>;
  initialMonth?: string;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function MiniCalendar({ weekendDays, holidays, initialMonth }: MiniCalendarProps) {
  const [month, setMonth] = useState(() => (initialMonth ?? todayISODate()).slice(0, 7));

  const days = useMemo(() => {
    const [year, monthNumber] = month.split('-').map(Number);
    const firstDay = `${month}-01`;
    const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const leading = dayOfWeek(firstDay);
    const cells: (ISODate | null)[] = Array.from({ length: leading }, () => null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(`${month}-${pad(day)}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [month]);

  const shiftMonth = (delta: number) => {
    const [year, monthNumber] = month.split('-').map(Number);
    const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
    setMonth(`${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`);
  };

  const [year, monthNumber] = month.split('-').map(Number);
  const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, monthNumber - 1, 1)),
  );
  const today = todayISODate();

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => shiftMonth(-1)} aria-label="Bulan sebelumnya">
          ‹
        </Button>
        <span className="text-xs font-medium text-slate-700">{monthLabel}</span>
        <Button variant="ghost" size="sm" onClick={() => shiftMonth(1)} aria-label="Bulan berikutnya">
          ›
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {DAY_SHORT.map((label) => (
          <div key={label} className="text-[10px] font-medium uppercase text-slate-400">
            {label}
          </div>
        ))}
        {days.map((day, index) => {
          if (!day) return <div key={`empty-${index}`} className="h-7" />;
          const isHoliday = holidays.has(day);
          const isWeekend = weekendDays.includes(dayOfWeek(day));
          const isToday = day === today;
          const classes = isHoliday
            ? 'bg-red-100 text-red-700'
            : isWeekend
              ? 'bg-slate-100 text-slate-400'
              : 'bg-white text-slate-600';
          return (
            <div
              key={day}
              className={`flex h-7 items-center justify-center rounded text-[11px] ${classes} ${
                isToday ? 'ring-1 ring-brand-600' : ''
              }`}
              title={
                isHoliday ? `${day} (hari libur)` : isWeekend ? `${day} (akhir pekan)` : day
              }
            >
              {Number(day.slice(8, 10))}
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-500">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-200" /> Akhir pekan
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-200" /> Hari libur
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-brand-600" /> Hari ini
        </span>
      </div>
    </div>
  );
}
