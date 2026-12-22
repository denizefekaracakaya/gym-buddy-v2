// Recipe preferences and favourites. Stored on this device only (localStorage):
// never written to the user's cloud row and never sent to the AI. Allergies can
// reveal health information, so only fixed codes are kept, saving is an explicit
// step in the UI, and everything can be deleted.

import { ALLERGENS, excludeAllergens, recipeAllergens } from './allergens';
import { FOODS_BY_ID } from './foods';
import type { AllergenCode, Recipe } from './types';

export type Diet = 'all' | 'pescatarian' | 'vegetarian' | 'vegan';

export const DIETS: { id: Diet; label: string }[] = [
    { id: 'all', label: 'Hepsi' },
    { id: 'pescatarian', label: 'Pesketaryen' },
    { id: 'vegetarian', label: 'Vejetaryen' },
    { id: 'vegan', label: 'Vegan' },
];

export interface RecipePreferences {
    diet: Diet;
    allergens: AllergenCode[];
    /** Food ids from the ingredient list (no free text). */
    dislikes: string[];
}

export const NO_PREFERENCES: RecipePreferences = { diet: 'all', allergens: [], dislikes: [] };

export const hasPreferences = (p: RecipePreferences): boolean => p.diet !== 'all' || p.allergens.length > 0 || p.dislikes.length > 0;

const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function normalizePreferences(raw: unknown): RecipePreferences {
    if (!isObj(raw)) return { ...NO_PREFERENCES };
    const allergens = strings(raw.allergens);
    return {
        diet: DIETS.some((d) => d.id === raw.diet) ? (raw.diet as Diet) : 'all',
        allergens: ALLERGENS.map((a) => a.code).filter((c) => allergens.includes(c)),
        dislikes: strings(raw.dislikes).filter((id) => FOODS_BY_ID.has(id)),
    };
}

/** Diet follows from the ingredients, never from a hand-written tag. */
export function matchesDiet(recipe: Recipe, diet: Diet): boolean {
    if (diet === 'all') return true;
    const animals = recipe.ingredients.map((i) => FOODS_BY_ID.get(i.food)?.animal).filter(Boolean);
    if (diet === 'vegan') return animals.length === 0;
    if (diet === 'vegetarian') return !animals.some((a) => a === 'meat' || a === 'fish' || a === 'shellfish');
    return !animals.includes('meat');
}

/**
 * Recipes that fit. Allergens that depend on the brand of a packaged
 * ingredient count as present: the cautious choice.
 */
export function applyPreferences(recipes: readonly Recipe[], p: RecipePreferences): Recipe[] {
    return excludeAllergens(recipes, p.allergens).filter(
        (r) => matchesDiet(r, p.diet) && !r.ingredients.some((i) => p.dislikes.includes(i.food)),
    );
}

export interface PreferenceConflicts {
    allergens: AllergenCode[];
    diet: boolean;
    dislikes: string[];
}

/** Why a recipe does not fit (it can still be opened directly); null when it does. */
export function preferenceConflicts(recipe: Recipe, p: RecipePreferences): PreferenceConflicts | null {
    const a = recipeAllergens(recipe);
    const allergens = p.allergens.filter((c) => a.contains.includes(c) || a.mayVaryByBrand.includes(c));
    const dislikes = p.dislikes.filter((id) => recipe.ingredients.some((i) => i.food === id));
    const diet = !matchesDiet(recipe, p.diet);
    return allergens.length || dislikes.length || diet ? { allergens, diet, dislikes } : null;
}

// ---------- device storage ----------

const PREFS_KEY = 'gym_buddy_recipe_preferences';
const FAVOURITES_KEY = 'gym_buddy_recipe_favourites';

function read(key: string): unknown {
    try {
        return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
        return null;
    }
}

function write(key: string, value: unknown): boolean {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

export const loadPreferences = (): RecipePreferences => normalizePreferences(read(PREFS_KEY));
/** False when the device refused to store it (the caller tells the user). */
export const savePreferences = (p: RecipePreferences): boolean => write(PREFS_KEY, normalizePreferences(p));

export function clearPreferences(): boolean {
    try {
        localStorage.removeItem(PREFS_KEY);
        return true;
    } catch {
        return false;
    }
}

export const loadFavourites = (): string[] => strings(read(FAVOURITES_KEY));
export const saveFavourites = (ids: readonly string[]): boolean => write(FAVOURITES_KEY, ids);
