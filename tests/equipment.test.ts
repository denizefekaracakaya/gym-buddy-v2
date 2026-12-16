import { describe, expect, it } from 'vitest';
import {
    EQUIPMENT_TYPES,
    dropUnselectedEquipment,
    equipmentSummary,
    isValidSelection,
    toEquipmentTypes,
    toggleEquipment,
    type EquipmentSelection,
    type EquipmentType,
} from '../lib/equipment';
import { toPlannedExercises } from '../lib/aiParse';
import { addPlanToNotebook } from '../lib/planNotebook';
import { dropUnselectedGroups } from '../lib/muscleGroups';

const pick = (...types: EquipmentType[]): EquipmentSelection => ({ mode: 'selected', types });

const COMBINATIONS: EquipmentType[][] = [
    ['machine'],
    ['free_weights'],
    ['bodyweight'],
    ['machine', 'free_weights'],
    ['machine', 'bodyweight'],
    ['free_weights', 'bodyweight'],
    ['machine', 'free_weights', 'bodyweight'],
];

describe('equipment selection', () => {
    it('toggles categories independently, in display order', () => {
        let s = toggleEquipment({ mode: 'all' }, 'bodyweight');
        expect(s).toEqual(pick('bodyweight'));
        s = toggleEquipment(s, 'machine');
        expect(s).toEqual(pick('machine', 'bodyweight'));
        s = toggleEquipment(s, 'bodyweight');
        expect(s).toEqual(pick('machine'));
        expect(toggleEquipment(s, 'machine')).toEqual(pick());
    });

    it('an empty selection is invalid and never becomes "Tümü"', () => {
        expect(isValidSelection(pick())).toBe(false);
        expect(() => toEquipmentTypes(pick())).toThrow(/Ekipmanla ilgili seçim/);
        expect(toEquipmentTypes({ mode: 'all' })).toEqual([]);
    });

    it('summarises the selection', () => {
        expect(equipmentSummary({ mode: 'all' })).toBe('Tümü');
        expect(equipmentSummary(pick('machine', 'free_weights'))).toBe('Makine + Serbest Ağırlık');
    });
});

describe('dropUnselectedEquipment', () => {
    const plan = [
        { name: 'Chest Press', equipmentType: 'machine' },
        { name: 'Bench Press', equipmentType: 'free_weights' },
        { name: 'Push Up', equipmentType: 'bodyweight' },
    ];

    it.each(COMBINATIONS.map((c) => [c.join(' + '), c] as const))('%s keeps exactly those categories', (_, allowed) => {
        const { kept, dropped } = dropUnselectedEquipment(allowed, plan);
        expect(kept.map((e) => e.equipmentType)).toEqual(allowed);
        expect(dropped).toHaveLength(plan.length - allowed.length);
    });

    it('unrestricted keeps all three categories, with the original objects', () => {
        const { kept, dropped } = dropUnselectedEquipment([], plan);
        expect(dropped).toEqual([]);
        kept.forEach((e, i) => expect(e).toBe(plan[i]));
    });

    it('leaves out and reports missing or unsupported categories, unrestricted plans included', () => {
        const odd: { name: string; equipmentType?: string }[] = [{ name: 'A' }, { name: 'B', equipmentType: 'cable' }, { name: 'C', equipmentType: 'Machine' }, plan[0]];
        for (const allowed of [[], ['machine']] as EquipmentType[][]) {
            const r = dropUnselectedEquipment(allowed, odd);
            expect(r.kept).toEqual([plan[0]]);
            expect(r.unclassified.map((e) => e.name)).toEqual(['A', 'B', 'C']);
            expect(r.disallowed).toEqual([]);
        }
    });

    it('an entirely incompatible plan keeps nothing', () => {
        expect(dropUnselectedEquipment(['bodyweight'], plan.slice(0, 2)).kept).toEqual([]);
    });

    it('combines with the muscle filter: both must pass', () => {
        const mixed = [
            { name: 'Row', muscleGroup: 'Sırt', equipmentType: 'free_weights' },
            { name: 'Lat Pulldown', muscleGroup: 'Sırt', equipmentType: 'machine' },
            { name: 'Squat', muscleGroup: 'Bacak', equipmentType: 'free_weights' },
        ];
        const byGroup = dropUnselectedGroups(['Sırt', 'Biceps'], mixed).kept;
        expect(dropUnselectedEquipment(['free_weights'], byGroup).kept.map((e) => e.name)).toEqual(['Row']);
    });
});

describe('equipment metadata in AI responses', () => {
    const raw = (equipmentType?: unknown) => [{ name: 'X', description: 'd', keyPoints: [], imagePromptEn: '', muscleGroup: 'Göğüs', equipmentType }];

    it.each(EQUIPMENT_TYPES)('keeps %s next to the muscle group', (type) => {
        expect(toPlannedExercises(raw(type))[0]).toMatchObject({ muscleGroup: 'Göğüs', equipmentType: type });
    });

    it.each([undefined, null, '', 'any', 'cable', 'Makine', 'MACHINE', 1, ['machine'], {}])('never guesses a category for %j', (bad) => {
        const out = toPlannedExercises(raw(bad));
        expect(out[0]).not.toHaveProperty('equipmentType');
        expect(dropUnselectedEquipment(['machine'], out).kept).toEqual([]);
    });
});

it('saved notebook entries keep their old shape (no equipment metadata)', () => {
    const ex = { name: 'Push Up', description: 'd', keyPoints: [], equipmentType: 'bodyweight' as const };
    expect(addPlanToNotebook({}, [ex], 'Göğüs', () => 'id')).toEqual({
        Göğüs: [{ id: 'id', name: 'Push Up', sets: [{ weight: '', reps: '' }] }],
    });
});
