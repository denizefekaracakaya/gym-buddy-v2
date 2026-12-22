// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Recipes from '../components/Recipes';
import RecipeDiscovery from '../components/RecipeDiscovery';
import { recipeAllergens } from '../lib/recipes/allergens';
import { RECIPES } from '../lib/recipes/catalog';
import { FOODS_BY_ID } from '../lib/recipes/foods';
import { NO_PREFERENCES, applyPreferences, loadPreferences, matchesDiet, normalizePreferences, preferenceConflicts, savePreferences } from '../lib/recipes/preferences';

beforeEach(() => localStorage.clear());
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const Harness: React.FC<{ initial?: string | null }> = ({ initial = null }) => {
    const [id, setId] = React.useState<string | null>(initial);
    return <Recipes selectedId={id} onSelect={setId} />;
};
const cardNames = () => screen.queryAllByTestId('recipe-card').map((c) => c.textContent ?? '');
const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('preference rules', () => {
    it('never lists a recipe that contains, or by brand may contain, an avoided allergen', () => {
        for (const code of new Set(RECIPES.flatMap((r) => [...recipeAllergens(r).contains, ...recipeAllergens(r).mayVaryByBrand]))) {
            const kept = applyPreferences(RECIPES, { ...NO_PREFERENCES, allergens: [code] });
            expect(kept.length).toBeLessThan(RECIPES.length);
            for (const r of kept) {
                const a = recipeAllergens(r);
                expect([...a.contains, ...a.mayVaryByBrand]).not.toContain(code);
            }
        }
    });
    it('diets are nested and follow the ingredients', () => {
        const n = (['all', 'pescatarian', 'vegetarian', 'vegan'] as const).map((d) => RECIPES.filter((r) => matchesDiet(r, d)).length);
        expect(n[0]).toBe(RECIPES.length);
        expect(n).toEqual([...n].sort((a, b) => b - a));
        for (const r of RECIPES.filter((x) => matchesDiet(x, 'vegan'))) for (const i of r.ingredients) expect(FOODS_BY_ID.get(i.food)?.animal).toBeFalsy();
    });
    it('explains conflicts, and drops unknown stored values', () => {
        const r = RECIPES[0];
        const food = r.ingredients[0].food;
        expect(preferenceConflicts(r, NO_PREFERENCES)).toBeNull();
        expect(preferenceConflicts(r, { ...NO_PREFERENCES, dislikes: [food] })?.dislikes).toEqual([food]);
        expect(normalizePreferences({ diet: 'x', allergens: ['nope'], dislikes: ['nope', food] })).toEqual({ diet: 'all', allergens: [], dislikes: [food] });
        localStorage.setItem('gym_buddy_recipe_preferences', '{broken');
        expect(loadPreferences()).toEqual(NO_PREFERENCES);
    });
});

describe('preferences in the UI', () => {
    it('stores nothing until "Kaydet", filters every list, and can be deleted', () => {
        render(<Harness />);
        fireEvent.click(button('Tercihler'));
        fireEvent.click(button('Vegan'));
        expect(localStorage.length).toBe(0);
        fireEvent.click(button('Kaydet'));
        expect(loadPreferences().diet).toBe('vegan');
        const vegan = RECIPES.filter((r) => matchesDiet(r, 'vegan'));
        expect(screen.getByTestId('preference-note').textContent).toContain(`${vegan.length} tarif`);
        for (const text of cardNames()) expect(vegan.some((r) => text.includes(r.name))).toBe(true);
        fireEvent.change(screen.getByRole('searchbox', { name: 'Tarif ara' }), { target: { value: 'hamsi' } });
        expect(cardNames()).toEqual([]);
        cleanup();

        render(<Harness />);
        fireEvent.click(button(/^Tercihler/));
        fireEvent.click(button('Tercihlerimi sil'));
        expect(localStorage.getItem('gym_buddy_recipe_preferences')).toBeNull();
        expect(cardNames().length).toBe(8 + RECIPES.length);
    });
    it('home shows only fitting recipes; a directly opened one carries a warning', () => {
        savePreferences({ ...NO_PREFERENCES, diet: 'vegan' });
        render(<RecipeDiscovery onOpenRecipe={() => undefined} onOpenAll={() => undefined} />);
        for (const text of cardNames()) expect(RECIPES.some((r) => text.includes(r.name) && matchesDiet(r, 'vegan'))).toBe(true);
        cleanup();
        render(<Harness initial={RECIPES.find((r) => !matchesDiet(r, 'vegan'))!.id} />);
        expect(screen.getByTestId('preference-conflict').textContent).toContain('beslenme biçimine uygun değil');
    });
    it('says so when the device cannot store the choice', () => {
        render(<Harness initial={RECIPES[0].id} />);
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('full');
        });
        fireEvent.click(button(`${RECIPES[0].name} favorilere ekle`));
        expect(screen.getByRole('alert').textContent).toContain('kaydedilemedi');
    });
    it('favourites are kept and get their own row', () => {
        render(<Harness initial={RECIPES[0].id} />);
        fireEvent.click(button(`${RECIPES[0].name} favorilere ekle`));
        cleanup();
        render(<Harness />);
        expect(screen.getByRole('heading', { name: 'Favorilerim' })).toBeTruthy();
    });
});
