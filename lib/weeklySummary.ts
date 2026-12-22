// Weekly summary of finished workouts ("Antrenmanı Bitir"). Pure selectors:
// they read sessions and never change them.

import type { SetLog, WorkoutSession } from '../types';
import { addDays } from './date';
import { sessionLocalDay } from './sessions';
import { weekKeys } from './weeklyPlan';

/** "62,5" and "62.5" → 62.5; anything that is not a positive number → 0. */
export function parseAmount(value: unknown): number {
    const n = parseFloat(String(value ?? '').trim().replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/** A set counts when repetitions were entered and it is not a warm-up. */
export const isWorkingSet = (s: SetLog): boolean => s?.type !== 'warmup' && parseAmount(s?.reps) > 0;

/** kg × reps. Without a weight (e.g. bodyweight sets) the volume is 0. */
export const setVolume = (s: SetLog): number => (isWorkingSet(s) ? parseAmount(s.weight) * parseAmount(s.reps) : 0);

export interface Totals {
    workouts: number;
    sets: number;
    /** Total kg × reps, rounded. */
    volume: number;
}

export interface WeekSummary extends Totals {
    days: (Totals & { key: string })[];
    previous: Totals;
}

function totals(sessions: readonly WorkoutSession[]): Totals {
    let sets = 0;
    let volume = 0;
    for (const s of sessions) {
        for (const ex of s.exercises ?? []) {
            for (const set of ex?.sets ?? []) {
                if (!isWorkingSet(set)) continue;
                sets++;
                volume += setVolume(set);
            }
        }
    }
    return { workouts: sessions.length, sets, volume: Math.round(volume) };
}

/** Sessions of the calendar week (Monday–Sunday, local time) that contains `today`. */
export function weekSummary(sessions: readonly WorkoutSession[], today: Date): WeekSummary {
    const byDay = new Map<string, WorkoutSession[]>();
    for (const s of sessions) {
        const day = s ? sessionLocalDay(s) : null;
        if (day) byDay.set(day, [...(byDay.get(day) ?? []), s]);
    }
    const of = (keys: string[]) => keys.flatMap((k) => byDay.get(k) ?? []);
    const keys = weekKeys(today);
    return {
        ...totals(of(keys)),
        days: keys.map((key) => ({ key, ...totals(byDay.get(key) ?? []) })),
        previous: totals(of(weekKeys(addDays(today, -7)))),
    };
}
