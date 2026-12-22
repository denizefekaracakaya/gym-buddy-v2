import React, { useMemo, useState } from 'react';
import type { WorkoutSession } from '../types';
import { WEEKDAYS, dateFromKey } from '../lib/weeklyPlan';
import { weekSummary, type Totals } from '../lib/weeklySummary';
import MuscleMap from './MuscleMap';

interface Props {
    sessions: WorkoutSession[];
    todayKey: string;
}

const nf = new Intl.NumberFormat('tr-TR');

const Stat: React.FC<{ label: string; value: string; id: keyof Totals; previous: string }> = ({ label, value, id, previous }) => (
    <div className="min-w-0 rounded-xl bg-slate-800/60 p-3" data-testid={`week-${id}`}>
        <p className="text-xs font-medium text-slate-400">{label}</p>
        <p className="mt-1 text-base sm:text-xl font-bold text-white tabular-nums whitespace-nowrap">{value}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">Geçen hafta {previous}</p>
    </div>
);

/** "Bu hafta": finished workouts of the current week and the 7-day muscle map. Read-only. */
const WeekProgress: React.FC<Props> = ({ sessions, todayKey }) => {
    const [showMap, setShowMap] = useState(false);
    const today = useMemo(() => dateFromKey(todayKey), [todayKey]);
    const week = useMemo(() => weekSummary(sessions, today), [sessions, today]);
    const max = Math.max(1, ...week.days.map((d) => d.sets));

    return (
        <section aria-labelledby="week-title" className="max-w-3xl mx-auto mb-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
            <h2 id="week-title" className="text-lg font-bold text-white">
                Bu Hafta
            </h2>
            <div className="mt-3 grid grid-cols-[1fr_1fr_1.4fr] gap-2">
                <Stat id="workouts" label="Antrenman" value={nf.format(week.workouts)} previous={nf.format(week.previous.workouts)} />
                <Stat id="sets" label="Set" value={nf.format(week.sets)} previous={nf.format(week.previous.sets)} />
                <Stat id="volume" label="Toplam ağırlık" value={`${nf.format(week.volume)} kg`} previous={`${nf.format(week.previous.volume)} kg`} />
            </div>

            <ul className="mt-4 grid grid-cols-7 gap-1.5" aria-label="Günlere göre set sayısı">
                {week.days.map((d, i) => (
                    <li key={d.key} className="flex flex-col items-center gap-1">
                        <span className="sr-only">
                            {WEEKDAYS[i].label}: {d.workouts} antrenman, {d.sets} set
                        </span>
                        <span aria-hidden="true" className="h-4 text-[11px] text-slate-300 tabular-nums">
                            {d.sets > 0 ? d.sets : d.workouts > 0 ? '✓' : ''}
                        </span>
                        <span aria-hidden="true" className="flex h-14 w-full items-end rounded bg-slate-800/60 overflow-hidden">
                            <span className="block w-full rounded bg-blue-500" style={{ height: `${d.sets > 0 ? Math.max(8, (d.sets / max) * 100) : 0}%` }} />
                        </span>
                        <span aria-hidden="true" className={`text-[11px] ${d.key === todayKey ? 'font-bold text-blue-300' : 'text-slate-400'}`}>
                            {WEEKDAYS[i].short}
                        </span>
                    </li>
                ))}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">
                {week.workouts === 0
                    ? 'Bu hafta tamamlanmış antrenman yok. Not Defteri\'nde "Antrenmanı Bitir"e dokunduğunuzda burada görünür.'
                    : 'Tekrar girilen setler sayılır; ısınma setleri sayılmaz. Toplam ağırlık = kg × tekrar.'}
            </p>

            <button
                type="button"
                aria-expanded={showMap}
                onClick={() => setShowMap((s) => !s)}
                className="mt-3 w-full min-h-[44px] rounded-lg bg-slate-800 text-slate-200 text-sm font-semibold hover:bg-slate-700"
            >
                {showMap ? 'Kas haritasını gizle' : 'Son 7 günün kas haritasını göster'}
            </button>
            {showMap && <MuscleMap sessions={sessions} today={today} />}
        </section>
    );
};

export default WeekProgress;
