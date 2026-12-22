import React, { useCallback, useMemo, useState } from 'react';
import { ALLERGENS, ALLERGEN_NOTICE } from '../../lib/recipes/allergens';
import { FOODS_BY_ID } from '../../lib/recipes/foods';
import {
    DIETS,
    NO_PREFERENCES,
    clearPreferences,
    hasPreferences,
    loadFavourites,
    loadPreferences,
    normalizePreferences,
    saveFavourites,
    savePreferences,
    type RecipePreferences,
} from '../../lib/recipes/preferences';
import { normalizeText } from '../../lib/recipes/search';

const STORAGE_ERROR = 'Bu cihaza kaydedilemedi. Seçiminiz uygulama kapanana kadar geçerli.';

/** Preferences and favourites of this device. Each screen reads them when it opens. */
export function useRecipePreferences() {
    const [prefs, setPrefs] = useState<RecipePreferences>(loadPreferences);
    const [favourites, setFavourites] = useState<string[]>(loadFavourites);
    const [storageError, setStorageError] = useState<string | null>(null);

    const save = useCallback((next: RecipePreferences) => {
        const clean = normalizePreferences(next);
        setPrefs(clean);
        setStorageError(savePreferences(clean) ? null : STORAGE_ERROR);
    }, []);
    const clear = useCallback(() => {
        setPrefs(NO_PREFERENCES);
        setStorageError(clearPreferences() ? null : 'Tercihler cihazdan silinemedi. Lütfen tekrar deneyin.');
    }, []);
    const toggleFavourite = useCallback(
        (id: string) => {
            const next = favourites.includes(id) ? favourites.filter((x) => x !== id) : [...favourites, id];
            setFavourites(next);
            setStorageError(saveFavourites(next) ? null : STORAGE_ERROR);
        },
        [favourites],
    );
    return { prefs, favourites, storageError, save, clear, toggleFavourite };
}

export const FavouriteButton: React.FC<{ name: string; active: boolean; onToggle: () => void; className?: string }> = ({
    name,
    active,
    onToggle,
    className = '',
}) => (
    <button
        type="button"
        aria-pressed={active}
        aria-label={active ? `${name} favorilerden çıkar` : `${name} favorilere ekle`}
        onClick={onToggle}
        className={`h-11 w-11 flex items-center justify-center rounded-full bg-slate-950/70 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            active ? 'text-rose-400' : 'text-white'
        } ${className}`}
    >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.3 6.3a4.5 4.5 0 000 6.4L12 20.4l7.7-7.7a4.5 4.5 0 00-6.4-6.4L12 7.6l-1.3-1.3a4.5 4.5 0 00-6.4 0z"
            />
        </svg>
    </button>
);

const chip = (active: boolean) =>
    `min-h-[40px] px-3 rounded-full text-sm font-medium border ${
        active ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
    }`;

const FOODS = [...FOODS_BY_ID.values()].sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr'));
const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

interface PanelProps {
    prefs: RecipePreferences;
    onSave: (p: RecipePreferences) => void;
    onClear: () => void;
    onClose: () => void;
}

/** Nothing is stored until "Kaydet": the text above it says what is kept and where. */
export const PreferencesPanel: React.FC<PanelProps> = ({ prefs, onSave, onClear, onClose }) => {
    const [draft, setDraft] = useState(prefs);
    const [query, setQuery] = useState('');
    const matches = useMemo(() => {
        const q = normalizeText(query);
        return q ? FOODS.filter((f) => normalizeText(f.nameTr).includes(q) && !draft.dislikes.includes(f.id)).slice(0, 8) : [];
    }, [query, draft.dislikes]);

    return (
        <section aria-labelledby="prefs-title" className="mb-4 rounded-xl border border-slate-700 bg-slate-900 p-4 space-y-5" data-testid="recipe-preferences">
            <h3 id="prefs-title" className="text-lg font-semibold text-white">
                Tarif tercihleri
            </h3>

            <div role="group" aria-label="Beslenme biçimi">
                <p className="mb-2 text-sm font-medium text-slate-300">Beslenme biçimi</p>
                <div className="flex flex-wrap gap-2">
                    {DIETS.map((d) => (
                        <button key={d.id} type="button" aria-pressed={draft.diet === d.id} onClick={() => setDraft({ ...draft, diet: d.id })} className={chip(draft.diet === d.id)}>
                            {d.label}
                        </button>
                    ))}
                </div>
            </div>

            <div role="group" aria-label="Kaçındığım alerjenler">
                <p className="text-sm font-medium text-slate-300">Kaçındığım alerjenler</p>
                <p className="mb-2 text-xs text-slate-400">Markaya göre bulunabilecek alerjenler de var sayılır; o tarifler gizlenir.</p>
                <div className="flex flex-wrap gap-2">
                    {ALLERGENS.map((a) => {
                        const on = draft.allergens.includes(a.code);
                        return (
                            <button
                                key={a.code}
                                type="button"
                                aria-pressed={on}
                                onClick={() => setDraft({ ...draft, allergens: toggle(draft.allergens, a.code) })}
                                className={chip(on)}
                            >
                                {a.labelTr}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div role="group" aria-label="Sevmediğim malzemeler">
                <label className="block text-sm font-medium text-slate-300">
                    Sevmediğim malzemeler
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Malzeme ara (örn. mantar)"
                        className="mt-2 w-full min-h-[44px] rounded-xl bg-slate-800 border border-slate-700 px-4 text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </label>
                {query.trim() !== '' && matches.length === 0 && <p className="mt-2 text-xs text-slate-400">Tariflerde böyle bir malzeme yok.</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                    {draft.dislikes.map((id) => (
                        <button key={id} type="button" aria-pressed="true" onClick={() => setDraft({ ...draft, dislikes: toggle(draft.dislikes, id) })} className={chip(true)}>
                            {FOODS_BY_ID.get(id)?.nameTr} ✕
                        </button>
                    ))}
                    {matches.map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            aria-pressed="false"
                            onClick={() => {
                                setDraft({ ...draft, dislikes: toggle(draft.dislikes, f.id) });
                                setQuery('');
                            }}
                            className={chip(false)}
                        >
                            + {f.nameTr}
                        </button>
                    ))}
                </div>
            </div>

            <div className="border-t border-slate-800 pt-4">
                <p className="text-xs text-slate-300">
                    Alerjiler sağlık bilgisi sayılabilir. "Kaydet"e dokunduğunuzda bu tercihler yalnızca bu telefonda saklanır; hesabınıza veya yapay
                    zekaya gönderilmez. İstediğiniz zaman silebilirsiniz.
                </p>
                <p className="mt-2 text-xs text-slate-400">{ALLERGEN_NOTICE}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            onSave(draft);
                            onClose();
                        }}
                        className="min-h-[44px] px-5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-500"
                    >
                        Kaydet
                    </button>
                    <button type="button" onClick={onClose} className="min-h-[44px] px-4 rounded-lg bg-slate-800 text-slate-200 text-sm font-medium hover:bg-slate-700">
                        Vazgeç
                    </button>
                    {hasPreferences(prefs) && (
                        <button
                            type="button"
                            onClick={() => {
                                onClear();
                                onClose();
                            }}
                            className="min-h-[44px] px-4 rounded-lg text-rose-300 text-sm font-medium hover:bg-slate-800"
                        >
                            Tercihlerimi sil
                        </button>
                    )}
                </div>
            </div>
        </section>
    );
};
