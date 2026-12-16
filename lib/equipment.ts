// Equipment categories for the AI workout planner: the single definition used by
// the app, the AI response parser and the AI proxy (no imports, so Deno can bundle it).

export const EQUIPMENT_TYPES = ['machine', 'free_weights', 'bodyweight'] as const;
export type EquipmentType = (typeof EQUIPMENT_TYPES)[number];

export const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
    machine: 'Makine',
    free_weights: 'Serbest Ağırlık',
    bodyweight: 'Vücut Ağırlığı',
};
export const ALL_EQUIPMENT_LABEL = 'Tümü';
export const EMPTY_EQUIPMENT_MESSAGE = 'Ekipmanla ilgili seçim yapın veya Tümü seçeneğini kullanın.';

/** "All" and "nothing selected" are different states: an empty selection is invalid, never "Tümü". */
export type EquipmentSelection = { mode: 'all' } | { mode: 'selected'; types: EquipmentType[] };

export const isEquipmentType = (v: unknown): v is EquipmentType => (EQUIPMENT_TYPES as readonly unknown[]).includes(v);

export const isValidSelection = (s: EquipmentSelection): boolean => s.mode === 'all' || s.types.length > 0;

/** Adds or removes one category, in display order. Coming from "Tümü", only the tapped category is selected. */
export function toggleEquipment(selection: EquipmentSelection, type: EquipmentType): EquipmentSelection {
    const current = selection.mode === 'all' ? [] : selection.types;
    return {
        mode: 'selected',
        types: EQUIPMENT_TYPES.filter((t) => (t === type ? !current.includes(t) : current.includes(t))),
    };
}

/** "Tümü", "Makine + Serbest Ağırlık", or "" when nothing is selected. */
export const equipmentSummary = (s: EquipmentSelection): string =>
    s.mode === 'all' ? ALL_EQUIPMENT_LABEL : s.types.map((t) => EQUIPMENT_LABELS[t]).join(' + ');

/**
 * Wire format: [] means unrestricted, so an empty explicit selection has no
 * valid encoding and is refused here instead of being sent as "Tümü".
 */
export function toEquipmentTypes(s: EquipmentSelection): EquipmentType[] {
    if (!isValidSelection(s)) throw new Error(EMPTY_EQUIPMENT_MESSAGE);
    return s.mode === 'all' ? [] : [...s.types];
}

export interface EquipmentFilterResult<T> {
    kept: T[];
    /** Everything left out: `disallowed` and `unclassified` together, in plan order. */
    dropped: T[];
    /** Valid category, but not one the user selected. */
    disallowed: T[];
    /** Missing or unsupported category, so the selection cannot be checked. */
    unclassified: T[];
}

/**
 * Enforces the equipment selection on an AI plan; the prompt alone is no
 * guarantee. `allowed` uses the wire format ([] = every category). Exercises
 * without a valid category are always left out, even in an unrestricted plan.
 */
export function dropUnselectedEquipment<T extends { equipmentType?: unknown }>(
    allowed: readonly EquipmentType[],
    exercises: readonly T[],
): EquipmentFilterResult<T> {
    const result: EquipmentFilterResult<T> = { kept: [], dropped: [], disallowed: [], unclassified: [] };
    for (const ex of exercises) {
        const type = ex.equipmentType;
        if (isEquipmentType(type) && (allowed.length === 0 || allowed.includes(type))) {
            result.kept.push(ex);
            continue;
        }
        result.dropped.push(ex);
        (isEquipmentType(type) ? result.disallowed : result.unclassified).push(ex);
    }
    return result;
}
