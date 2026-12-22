import React, { useMemo, useState } from 'react';
import { ALL_BODY, MUSCLE_GROUPS, categoryLabel, groupLabel, planCategoryName } from '../lib/muscleGroups';
import { WEEKDAYS, dateFromKey, isEmptyPlan, setDay, toggleDayGroup, weekdayOf, type Weekday, type WeeklyPlan } from '../lib/weeklyPlan';

interface Props {
    plan: WeeklyPlan;
    onChange: (plan: WeeklyPlan) => void;
    /** Local YYYY-MM-DD, kept current by App. */
    todayKey: string;
    /** Notebook tabs that already hold exercises. */
    notebookCategories: readonly string[];
    onOpenNotebook: (category: string) => void;
    /** Opens the AI planner with these groups selected. */
    onCreatePlan: (groups: string[]) => void;
}

/** "Haftalık program": which muscle groups on which day. Saved with the profile. */
const WeeklySchedule: React.FC<Props> = ({ plan, onChange, todayKey, notebookCategories, onOpenNotebook, onCreatePlan }) => {
    const today = useMemo(() => weekdayOf(dateFromKey(todayKey)), [todayKey]);
    const [selected, setSelected] = useState<Weekday | null>(null);
    const [editing, setEditing] = useState(false);
    const day = selected ?? today;
    const groups = plan[day] ?? [];
    const category = planCategoryName(groups);
    const info = WEEKDAYS.find((d) => d.id === day)!;
    const empty = isEmptyPlan(plan);

    return (
        <section aria-labelledby="schedule-title" className="max-w-3xl mx-auto mb-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
                <h2 id="schedule-title" className="text-lg font-bold text-white">
                    Haftalık Program
                </h2>
                <button
                    type="button"
                    aria-expanded={editing}
                    onClick={() => setEditing((e) => !e)}
                    className="shrink-0 min-h-[40px] px-3 rounded-lg bg-slate-800 text-slate-200 text-sm font-semibold hover:bg-slate-700"
                >
                    {editing ? 'Bitti' : 'Düzenle'}
                </button>
            </div>

            <div className="mt-3 grid grid-cols-7 gap-1" role="group" aria-label="Günler">
                {WEEKDAYS.map((d) => {
                    const planned = plan[d.id] ?? [];
                    return (
                        <button
                            key={d.id}
                            type="button"
                            aria-pressed={d.id === day}
                            aria-label={`${d.label}${d.id === today ? ' (bugün)' : ''}: ${planned.length ? planned.map(groupLabel).join(', ') : 'dinlenme'}`}
                            onClick={() => setSelected(d.id)}
                            className={`min-w-0 min-h-[52px] rounded-lg px-0.5 py-1.5 text-center ${d.id === day ? 'bg-blue-600 text-white' : 'bg-slate-800/70 text-slate-300'} ${
                                d.id === today ? 'ring-1 ring-blue-300' : ''
                            }`}
                        >
                            <span className="block text-xs font-semibold">{d.short}</span>
                            <span aria-hidden="true" className="mt-1 block text-[11px]">
                                {planned.length ? '●' : '–'}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="mt-3" aria-live="polite">
                <p className="text-sm text-slate-300 break-words" data-testid="schedule-day">
                    {info.label}
                    {day === today ? ' (bugün)' : ''}:{' '}
                    <span className="font-semibold text-white">{groups.length ? categoryLabel(category) : empty ? 'henüz planlanmadı' : 'dinlenme günü'}</span>
                </p>
                {empty && !editing && <p className="mt-1 text-xs text-slate-400">Hangi gün hangi bölgeyi çalışacağınızı seçmek için "Düzenle"ye dokunun.</p>}
            </div>

            {editing ? (
                <div className="mt-3">
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label={`${info.label} kas grupları`}>
                        {MUSCLE_GROUPS.map((g) => {
                            const on = groups.includes(g);
                            return (
                                <button
                                    key={g}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => onChange(toggleDayGroup(plan, day, g))}
                                    className={`min-h-[44px] rounded-lg px-1.5 text-xs font-semibold break-words ${on ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300'}`}
                                >
                                    {on && <span aria-hidden="true">✓ </span>}
                                    {groupLabel(g)}
                                </button>
                            );
                        })}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3">
                        <p className="text-xs text-slate-400">"{ALL_BODY}" tek başına seçilir. Değişiklikler otomatik kaydedilir.</p>
                        <button
                            type="button"
                            disabled={groups.length === 0}
                            onClick={() => onChange(setDay(plan, day, []))}
                            className="shrink-0 min-h-[40px] px-3 rounded-lg text-xs font-semibold text-slate-200 bg-slate-800 disabled:opacity-40"
                        >
                            Dinlenme günü
                        </button>
                    </div>
                </div>
            ) : (
                groups.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                        {notebookCategories.includes(category) && (
                            <button
                                type="button"
                                onClick={() => onOpenNotebook(category)}
                                className="min-h-[44px] px-4 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-500"
                            >
                                Not defterinde aç
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => onCreatePlan(groups)}
                            className="min-h-[44px] px-4 rounded-lg bg-slate-800 text-slate-200 text-sm font-semibold hover:bg-slate-700"
                        >
                            Bu gün için plan oluştur
                        </button>
                    </div>
                )
            )}
        </section>
    );
};

export default WeeklySchedule;
