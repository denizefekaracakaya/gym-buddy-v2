import { describe, expect, it } from 'vitest';
import { dateFromKey, isEmptyPlan, normalizeWeeklyPlan, setDay, toggleDayGroup, weekKeys, weekdayOf } from '../lib/weeklyPlan';
import { parseAmount, weekSummary } from '../lib/weeklySummary';
import { loadLevel, muscleLoad, musclesOf } from '../lib/muscleMap';
import { hasUserContent, normalizeUserData } from '../services/userData';
import type { SetLog, WorkoutSession } from '../types';

const set = (weight: string, reps: string, type?: string) => ({ weight, reps, ...(type ? { type } : {}) }) as unknown as SetLog;
const session = (day: string, name: string, sets: SetLog[], category = '') =>
    ({ id: `${day}-${name}`, completedAt: new Date(`${day}T18:00:00`).toISOString(), category, exercises: [{ id: name, name, sets }] }) as WorkoutSession;
const today = dateFromKey('2026-12-22'); // Tuesday

describe('weekly plan', () => {
    it('uses Monday-first local weeks, also on Sundays and across the new year', () => {
        expect(weekdayOf(today)).toBe('2');
        expect(weekKeys(today)[0]).toBe('2026-12-21');
        expect(weekKeys(dateFromKey('2026-12-27'))[0]).toBe('2026-12-21');
        expect(weekKeys(dateFromKey('2027-01-01'))).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    });
    it('drops unknown days and groups; an emptied day is a rest day', () => {
        expect(normalizeWeeklyPlan({ '1': ['Omuz', 'Göğüs', 'x'], '8': ['Sırt'], '2': 'Sırt', '3': [] })).toEqual({ '1': ['Göğüs', 'Omuz'] });
        for (const bad of [null, [], 'x', 3]) expect(normalizeWeeklyPlan(bad)).toEqual({});
        const plan = toggleDayGroup({}, '1', 'Bilek');
        expect(plan).toEqual({ '1': ['Bilek'] });
        expect(isEmptyPlan(toggleDayGroup(plan, '1', 'Bilek'))).toBe(true);
        expect(plan).toEqual({ '1': ['Bilek'] });
        expect(setDay(plan, '1', [])).toEqual({});
    });
    it('survives loading and counts as user content', () => {
        const data = normalizeUserData({ profile: { weeklyPlan: { '1': ['Göğüs'] } } } as never);
        expect(data.profile.weeklyPlan).toEqual({ '1': ['Göğüs'] });
        expect(hasUserContent(data)).toBe(true);
    });
});

describe('weekly summary', () => {
    it('parses decimal commas and rejects non-amounts', () => {
        expect(parseAmount('62,5')).toBe(62.5);
        for (const v of ['', 'abc', '-5', undefined]) expect(parseAmount(v)).toBe(0);
    });
    it('counts this week and last week separately, without warm-ups or empty sets', () => {
        const s = weekSummary(
            [
                session('2026-12-21', 'Bench Press', [set('20', '10', 'warmup'), set('62,5', '8'), set('60', '')]),
                session('2026-12-22', 'Push-up', [set('', '15')]),
                session('2026-12-20', 'Squat', [set('100', '5')]),
                session('2026-12-13', 'Squat', [set('100', '5')]),
            ],
            today,
        );
        expect(s).toMatchObject({ workouts: 2, sets: 2, volume: 500, previous: { workouts: 1, sets: 1, volume: 500 } });
        expect(s.days.map((d) => d.sets)).toEqual([1, 1, 0, 0, 0, 0, 0]);
    });
    it('handles no sessions', () => {
        expect(weekSummary([], today)).toMatchObject({ workouts: 0, sets: 0, volume: 0 });
    });
});

describe('muscle map', () => {
    it.each([
        ['Bench Press', 'chest'],
        ['Incline Dumbbell Curl', 'biceps'],
        ['Hammer Curl', 'biceps'],
        ['Lying Leg Curl', 'hamstrings'],
        ['Reverse Curl', 'forearms'],
        ["Farmer's Walk", 'forearms'],
        ['Dead Hang (Barfiks Barında Asılı Kalma)', 'forearms'],
        ['Cable Wrist Extension (Kablo ile Bilek Uzatma)', 'forearms'],
        ['Romanian Deadlift', 'hamstrings'],
        ['Overhead Triceps Extension', 'triceps'],
        ['Close-Grip Bench Press', 'triceps'],
        ['Seated Cable Row', 'back'],
        ['Upright Row', 'shoulders'],
        ['Standing Calf Raise', 'calves'],
        ['Leg Press', 'quads'],
        ['Hanging Leg Raise', 'abs'],
        ['Şınav', 'chest'],
        ['Barfiks', 'back'],
        ['Mekik', 'abs'],
        ['Omuz Silkme', 'traps'],
    ])('%s → %s', (name, muscle) => {
        expect(musclesOf(name)?.primary).toContain(muscle);
    });
    it('falls back to a single-group category, and never guesses otherwise', () => {
        expect(musclesOf('Hareket X', 'Bilek')?.primary).toEqual(['forearms']);
        expect(musclesOf('Hareket X', 'Göğüs + Omuz')).toBeNull();
        expect(musclesOf('Koşu', 'Kardiyo')).toBeNull();
    });
    it('covers exactly the last 7 local days; secondary muscles count half', () => {
        const three = [set('60', '8'), set('60', '8'), set('60', '8')];
        const load = muscleLoad(
            [session('2026-12-16', 'Bench Press', three), session('2026-12-15', 'Squat', three), session('2026-12-22', 'Hareket X', three)],
            today,
        );
        expect(load.sets).toEqual({ chest: 3, triceps: 1.5, shoulders: 1.5 });
        expect(load.unmapped).toEqual(['Hareket X']);
    });
    it('levels', () => {
        expect([undefined, 0, 0.5, 4.5, 5, 9.5, 10].map(loadLevel)).toEqual([0, 0, 1, 1, 2, 2, 3]);
    });
});
