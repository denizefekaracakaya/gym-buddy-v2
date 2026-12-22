// Exercise name → muscles, for the 7-day muscle map. Deterministic keyword
// rules over Turkish and English names (no AI, no network). A name no rule
// knows falls back to its notebook category; if that says nothing either, the
// exercise is reported as unmapped instead of being guessed.

import type { WorkoutSession } from '../types';
import { addDays, localDateKey } from './date';
import { muscleGroupsOfCategory } from './muscleGroups';
import { normalizeText } from './recipes/search';
import { sessionLocalDay } from './sessions';
import { isWorkingSet } from './weeklySummary';

export type Muscle =
    | 'chest'
    | 'shoulders'
    | 'biceps'
    | 'triceps'
    | 'forearms'
    | 'abs'
    | 'traps'
    | 'back'
    | 'lower_back'
    | 'glutes'
    | 'quads'
    | 'hamstrings'
    | 'calves';

export const MUSCLE_LABELS: Record<Muscle, string> = {
    chest: 'Göğüs',
    shoulders: 'Omuz',
    biceps: 'Ön kol (biceps)',
    triceps: 'Arka kol (triceps)',
    forearms: 'Bilek',
    abs: 'Karın',
    traps: 'Trapez',
    back: 'Sırt',
    lower_back: 'Bel',
    glutes: 'Kalça',
    quads: 'Ön bacak',
    hamstrings: 'Arka bacak',
    calves: 'Baldır',
};
export const MUSCLES = Object.keys(MUSCLE_LABELS) as Muscle[];

export interface MuscleTarget {
    primary: Muscle[];
    secondary: Muscle[];
}

const t = (primary: Muscle[], secondary: Muscle[] = []): MuscleTarget => ({ primary, secondary });

/** First match wins, so specific movements come before general words. */
const RULES: [RegExp, MuscleTarget][] = [
    [/calf|calves|baldir|ayak bile/, t(['calves'])],
    [/farmer|dead hang/, t(['forearms'], ['traps'])],
    [/wrist|bilek|forearm|onkol|reverse (barbell |dumbbell |cable |ez.?bar )?curl/, t(['forearms'])],
    [/leg curl|hamstring|nordic|bacak curl|bacak bukme/, t(['hamstrings'])],
    [/romanian|\brdl\b|stiff.?leg|good ?morning/, t(['hamstrings'], ['glutes', 'lower_back'])],
    [/swing/, t(['glutes', 'hamstrings'], ['lower_back'])],
    [/deadlift|olu kaldiris/, t(['lower_back', 'glutes', 'hamstrings'], ['traps', 'forearms'])],
    [/hip thrust|glute|kalca|donkey/, t(['glutes'], ['hamstrings'])],
    [/leg extension|bacak acma|bacak uzatma/, t(['quads'])],
    [/thruster/, t(['quads', 'shoulders'], ['glutes', 'triceps'])],
    [/squat|lunge|leg press|step.?up|wall sit|comelme|bacak pres|hamle/, t(['quads'], ['glutes'])],
    [/crunch|plank|sit.?up|mekik|karin|leg raise|knee raise|bacak kaldirma|diz cekme|russian twist|hollow|mountain climber|dead bug|\bab wheel|rollout|\bv.?up/, t(['abs'])],
    [/hyperextension|back extension|superman|bird.?dog/, t(['lower_back'], ['glutes'])],
    [/face pull|reverse (pec|fly|machine fly|cable fly|dumbbell fly)|rear delt|arka omuz/, t(['shoulders'], ['back'])],
    [/bench dip|tricep|triseps|arka kol|push.?down|skull|french press|kickback|close.?grip (bench|push)|diamond/, t(['triceps'], ['chest'])],
    [/hammer curl|cekic/, t(['biceps'], ['forearms'])],
    [/curl|bicep|biseps|pazu/, t(['biceps'])],
    [/shrug|omuz silkme|trapez/, t(['traps'])],
    [/lateral raise|front raise|side raise|yana acis|upright row/, t(['shoulders'])],
    [/shoulder|omuz|overhead press|military|arnold|pike|handstand/, t(['shoulders'], ['triceps'])],
    [/pull.?up|chin.?up|barfiks|pull.?down|\brows?\b|kurek|pull.?over/, t(['back'], ['biceps'])],
    [/\bdips?\b/, t(['chest', 'triceps'], ['shoulders'])],
    [/fly|flye|crossover|cross.?over|pec deck/, t(['chest'])],
    [/bench|chest|gogus|push.?up|sinav|(incline|decline).*press|floor press/, t(['chest'], ['triceps', 'shoulders'])],
];

const BY_GROUP: Record<string, Muscle[]> = {
    Göğüs: ['chest'],
    Sırt: ['back'],
    Bacak: ['quads'],
    Omuz: ['shoulders'],
    Biceps: ['biceps'],
    Triceps: ['triceps'],
    Bilek: ['forearms'],
    Karın: ['abs'],
};

/** Muscles of an exercise, or null when neither its name nor its category tells. */
export function musclesOf(name: string, category = ''): MuscleTarget | null {
    const text = normalizeText(name);
    for (const [re, target] of RULES) if (re.test(text)) return target;
    // Only a single-group category is evidence; "Göğüs + Omuz" could be either.
    const groups = muscleGroupsOfCategory(category);
    const muscles = groups.length === 1 ? BY_GROUP[groups[0]] : undefined;
    return muscles ? t(muscles) : null;
}

export interface MuscleLoad {
    /** Working sets per muscle: a primary muscle gets 1 per set, a secondary one 0.5. */
    sets: Partial<Record<Muscle, number>>;
    /** Names of exercises with working sets that could not be placed on the map. */
    unmapped: string[];
}

/** Load of the last `days` local days, today included. */
export function muscleLoad(sessions: readonly WorkoutSession[], today: Date, days = 7): MuscleLoad {
    const from = localDateKey(addDays(today, -(days - 1)));
    const to = localDateKey(today);
    const sets: Partial<Record<Muscle, number>> = {};
    const unmapped = new Set<string>();
    for (const s of sessions) {
        const day = s ? sessionLocalDay(s) : null;
        if (!day || day < from || day > to) continue;
        for (const ex of s.exercises ?? []) {
            const n = (ex?.sets ?? []).filter(isWorkingSet).length;
            if (n === 0) continue;
            const target = musclesOf(ex.name ?? '', s.category);
            if (!target) {
                unmapped.add(ex.name);
                continue;
            }
            for (const m of target.primary) sets[m] = (sets[m] ?? 0) + n;
            for (const m of target.secondary) sets[m] = (sets[m] ?? 0) + n / 2;
        }
    }
    return { sets, unmapped: [...unmapped] };
}

export type LoadLevel = 0 | 1 | 2 | 3;
/** 0 = none, 1 = under 5 sets, 2 = 5–9, 3 = 10 or more. */
export function loadLevel(sets: number | undefined): LoadLevel {
    if (!sets || sets <= 0) return 0;
    return sets < 5 ? 1 : sets < 10 ? 2 : 3;
}
