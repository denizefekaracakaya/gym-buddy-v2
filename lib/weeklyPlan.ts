// Weekly schedule: which muscle groups on which weekday. Pure functions.
//
// Stored in the user's own row as `profile.weeklyPlan`. `profile` is a JSONB
// object that every app version since beta.1 reads and writes back whole, so
// no migration is needed and an older version keeps the schedule untouched.

import { localDateKey } from './date';
import { normalizeMuscleGroups, toggleMuscleGroup } from './muscleGroups';

/** ISO weekday: '1' = Monday … '7' = Sunday. */
export type Weekday = '1' | '2' | '3' | '4' | '5' | '6' | '7';
export type WeeklyPlan = Partial<Record<Weekday, string[]>>;

export const WEEKDAYS: { id: Weekday; label: string; short: string }[] = [
    { id: '1', label: 'Pazartesi', short: 'Pzt' },
    { id: '2', label: 'Salı', short: 'Sal' },
    { id: '3', label: 'Çarşamba', short: 'Çar' },
    { id: '4', label: 'Perşembe', short: 'Per' },
    { id: '5', label: 'Cuma', short: 'Cum' },
    { id: '6', label: 'Cumartesi', short: 'Cmt' },
    { id: '7', label: 'Pazar', short: 'Paz' },
];

export function weekdayOf(date: Date): Weekday {
    return String(date.getDay() || 7) as Weekday;
}

/** Local date of a YYYY-MM-DD key (never parsed as UTC). */
export function dateFromKey(key: string): Date {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
}

/** Monday of the week `date` is in, at local midnight. */
export function weekStart(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() - (Number(weekdayOf(date)) - 1));
}

/** The seven local day keys of the week, Monday first. */
export function weekKeys(date: Date): string[] {
    const s = weekStart(date);
    return WEEKDAYS.map((_, i) => localDateKey(new Date(s.getFullYear(), s.getMonth(), s.getDate() + i)));
}

/** Reads whatever is stored; unknown days and groups are dropped. */
export function normalizeWeeklyPlan(raw: unknown): WeeklyPlan {
    const out: WeeklyPlan = {};
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
    for (const { id } of WEEKDAYS) {
        const list = (raw as Record<string, unknown>)[id];
        if (!Array.isArray(list)) continue;
        const groups = normalizeMuscleGroups(list);
        if (groups.length) out[id] = groups;
    }
    return out;
}

export const isEmptyPlan = (plan: WeeklyPlan): boolean => WEEKDAYS.every((d) => !plan[d.id]?.length);

/** Adds or removes a group on one day; a day without groups is a rest day. */
export function toggleDayGroup(plan: WeeklyPlan, day: Weekday, group: string): WeeklyPlan {
    return setDay(plan, day, toggleMuscleGroup(plan[day] ?? [], group));
}

export function setDay(plan: WeeklyPlan, day: Weekday, groups: readonly string[]): WeeklyPlan {
    const next = { ...plan };
    const clean = normalizeMuscleGroups(groups);
    if (clean.length) next[day] = clean;
    else delete next[day];
    return next;
}
