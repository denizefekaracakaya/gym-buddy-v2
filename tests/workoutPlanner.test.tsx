// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const ai = vi.hoisted(() => ({ generateWorkoutPlan: vi.fn(), generateExerciseImage: vi.fn() }));
vi.mock('../services/geminiService', () => ({
    aiConfigured: true,
    generateWorkoutPlan: ai.generateWorkoutPlan,
    generateExerciseImage: ai.generateExerciseImage,
    getErrorMessage: (e: unknown) => String(e),
}));
vi.mock('../services/native', () => ({ openExternal: vi.fn() }));

import { WorkoutPlanner } from '../components/WorkoutPlanner';
import { groupLabel } from '../lib/muscleGroups';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const chip = (name: string) => screen.getByRole('button', { name: new RegExp(`^(✓)?${esc(groupLabel(name))}$`) });
const pressed = (group = 'Kas grupları') =>
    within(screen.getByRole('group', { name: group }))
        .getAllByRole('button')
        .filter((b) => b.getAttribute('aria-pressed') === 'true')
        .map((b) => b.textContent?.replace('✓', ''));

beforeEach(() => {
    ai.generateExerciseImage.mockRejectedValue(new Error('no image quota'));
    ai.generateWorkoutPlan.mockResolvedValue([
        { name: 'Bench Press', description: 'd', keyPoints: ['k'], muscleGroup: 'Göğüs', equipmentType: 'free_weights' },
        { name: 'Overhead Press', description: 'd', keyPoints: [], muscleGroup: 'Omuz', equipmentType: 'free_weights' },
    ]);
});
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('WorkoutPlanner multi-muscle selection', () => {
    it('selects several groups, shows the day summary, and generates one plan for all of them', async () => {
        const onSavePlan = vi.fn();
        render(<WorkoutPlanner isLoggedIn onSavePlan={onSavePlan} onLoginRedirect={vi.fn()} />);
        expect(pressed()).toEqual(['Tüm Vücut']);

        fireEvent.click(chip('Göğüs'));
        fireEvent.click(chip('Triceps'));
        fireEvent.click(chip('Omuz'));
        expect(pressed()).toEqual(['Göğüs', 'Omuz', 'Arka Kol (Triceps)']);
        expect(screen.getByTestId('selected-groups').textContent).toContain('Göğüs + Omuz + Arka Kol (Triceps)');

        fireEvent.click(screen.getByRole('button', { name: 'Antrenman Planı Oluştur' }));
        await screen.findByText('Bench Press');
        expect(ai.generateWorkoutPlan).toHaveBeenCalledWith(['Göğüs', 'Omuz', 'Triceps'], [], '3 gün', '45 dakika');
        // Triceps got no exercise: the user is told, nothing is changed silently.
        expect(screen.getByText(/egzersiz içermiyor: Arka Kol \(Triceps\)/)).toBeTruthy();

        // Changing chips after generating does not change what the shown plan is saved as.
        fireEvent.click(chip('Bacak'));
        fireEvent.click(screen.getByRole('button', { name: 'Bu Planı Kaydet' }));
        expect(onSavePlan).toHaveBeenCalledWith(expect.any(Array), 'Göğüs + Omuz + Triceps');
    });

    it('leaves out exercises the AI assigned to a group that was not selected', async () => {
        ai.generateWorkoutPlan.mockResolvedValueOnce([
            { name: 'Bench Press', description: 'd', keyPoints: [], muscleGroup: 'Göğüs', equipmentType: 'free_weights' },
            { name: 'Squat', description: 'd', keyPoints: [], muscleGroup: 'Bacak', equipmentType: 'free_weights' },
            { name: 'Overhead Press', description: 'd', keyPoints: [], muscleGroup: 'Omuz', equipmentType: 'free_weights' },
        ]);
        const onSavePlan = vi.fn();
        render(<WorkoutPlanner isLoggedIn onSavePlan={onSavePlan} onLoginRedirect={vi.fn()} />);
        fireEvent.click(chip('Göğüs'));
        fireEvent.click(chip('Omuz'));
        fireEvent.click(screen.getByRole('button', { name: 'Antrenman Planı Oluştur' }));
        await screen.findByText('Bench Press');
        expect(screen.queryByText('Squat')).toBeNull();
        expect(screen.getByTestId('dropped-note').textContent).toContain('1 egzersiz');
        fireEvent.click(screen.getByRole('button', { name: 'Bu Planı Kaydet' }));
        expect(onSavePlan.mock.calls[0][0].map((e: { name: string }) => e.name)).toEqual(['Bench Press', 'Overhead Press']);
    });

    it('deselecting every group disables generation; "Tüm Vücut" is exclusive', () => {
        render(<WorkoutPlanner isLoggedIn onSavePlan={vi.fn()} onLoginRedirect={vi.fn()} />);
        fireEvent.click(chip('Tüm Vücut'));
        expect(pressed()).toEqual([]);
        expect(screen.getByText('Plan oluşturmak için en az bir kas grubu seçin.')).toBeTruthy();
        expect((screen.getByRole('button', { name: 'Antrenman Planı Oluştur' }) as HTMLButtonElement).disabled).toBe(true);

        fireEvent.click(chip('Sırt'));
        fireEvent.click(chip('Tüm Vücut'));
        expect(pressed()).toEqual(['Tüm Vücut']);
    });

    it('warns about volume when the duration is short for many groups, without blocking', () => {
        render(<WorkoutPlanner isLoggedIn onSavePlan={vi.fn()} onLoginRedirect={vi.fn()} />);
        for (const g of ['Göğüs', 'Omuz', 'Biceps', 'Triceps', 'Karın']) fireEvent.click(chip(g));
        expect(screen.getByRole('note').textContent).toMatch(/5 kas grubu yoğun olabilir/);
        expect((screen.getByRole('button', { name: 'Antrenman Planı Oluştur' }) as HTMLButtonElement).disabled).toBe(false);
    });

    it('a single group is saved under its legacy notebook name', async () => {
        const onSavePlan = vi.fn();
        render(<WorkoutPlanner isLoggedIn onSavePlan={onSavePlan} onLoginRedirect={vi.fn()} />);
        fireEvent.click(chip('Bacak'));
        fireEvent.click(screen.getByRole('button', { name: 'Antrenman Planı Oluştur' }));
        await screen.findByText('Bench Press');
        expect(ai.generateWorkoutPlan).toHaveBeenCalledWith(['Bacak'], [], '3 gün', '45 dakika');
        fireEvent.click(screen.getByRole('button', { name: 'Bu Planı Kaydet' }));
        await waitFor(() => expect(onSavePlan).toHaveBeenCalledWith(expect.any(Array), 'Bacak'));
    });
});

describe('WorkoutPlanner multi-equipment selection', () => {
    const EQUIPMENT = 'Ekipman türleri';
    const generate = () => screen.getByRole('button', { name: 'Antrenman Planı Oluştur' }) as HTMLButtonElement;
    const summary = () => screen.getByTestId('selected-equipment').textContent;
    const ex = (name: string, equipmentType?: string, muscleGroup = 'Göğüs') => ({ name, description: 'd', keyPoints: [], muscleGroup, equipmentType });
    const setup = () => {
        const onSavePlan = vi.fn();
        render(<WorkoutPlanner isLoggedIn onSavePlan={onSavePlan} onLoginRedirect={vi.fn()} />);
        return onSavePlan;
    };

    it('starts with "Tümü"; categories add up and toggle independently', () => {
        setup();
        expect(pressed(EQUIPMENT)).toEqual(['Tümü']);
        fireEvent.click(chip('Makine'));
        expect(pressed(EQUIPMENT)).toEqual(['Makine']);
        fireEvent.click(chip('Serbest Ağırlık'));
        expect(pressed(EQUIPMENT)).toEqual(['Makine', 'Serbest Ağırlık']);
        expect(summary()).toBe('Seçilen ekipmanlar: Makine + Serbest Ağırlık');
        fireEvent.click(chip('Vücut Ağırlığı'));
        expect(pressed(EQUIPMENT)).toEqual(['Makine', 'Serbest Ağırlık', 'Vücut Ağırlığı']);
        fireEvent.click(chip('Serbest Ağırlık'));
        expect(pressed(EQUIPMENT)).toEqual(['Makine', 'Vücut Ağırlığı']);
        fireEvent.click(chip('Tümü'));
        expect(pressed(EQUIPMENT)).toEqual(['Tümü']);
        expect(summary()).toBe('Seçilen ekipmanlar: Tümü');
    });

    it('removing the last category blocks generation and explains why', () => {
        setup();
        fireEvent.click(chip('Makine'));
        fireEvent.click(chip('Makine'));
        expect(pressed(EQUIPMENT)).toEqual([]);
        expect(screen.getByText('Ekipmanla ilgili seçim yapın veya Tümü seçeneğini kullanın.')).toBeTruthy();
        expect(generate().disabled).toBe(true);
        fireEvent.click(generate());
        expect(ai.generateWorkoutPlan).not.toHaveBeenCalled();
        fireEvent.click(chip('Tümü'));
        expect(generate().disabled).toBe(false);
    });

    it('equipment and muscle choices do not reset each other', () => {
        setup();
        fireEvent.click(chip('Göğüs'));
        fireEvent.click(chip('Makine'));
        fireEvent.click(chip('Omuz'));
        fireEvent.click(chip('Vücut Ağırlığı'));
        expect(pressed()).toEqual(['Göğüs', 'Omuz']);
        expect(pressed(EQUIPMENT)).toEqual(['Makine', 'Vücut Ağırlığı']);
    });

    it.each([
        [['Göğüs', 'Omuz'], ['Makine', 'Serbest Ağırlık'], ['machine', 'free_weights']],
        [['Göğüs', 'Omuz', 'Triceps'], ['Vücut Ağırlığı', 'Makine'], ['machine', 'bodyweight']],
        [['Sırt', 'Biceps'], ['Serbest Ağırlık'], ['free_weights']],
        [['Göğüs'], ['Makine', 'Serbest Ağırlık', 'Vücut Ağırlığı'], ['machine', 'free_weights', 'bodyweight']],
    ])('sends %j with %j as %j', async (muscles, equipment, types) => {
        setup();
        for (const c of [...muscles, ...equipment]) fireEvent.click(chip(c));
        fireEvent.click(generate());
        await waitFor(() => expect(ai.generateWorkoutPlan).toHaveBeenCalledWith(muscles, types, '3 gün', '45 dakika'));
    });

    it('shows and saves only allowed exercises, and counts what was removed', async () => {
        ai.generateWorkoutPlan.mockResolvedValueOnce([
            ex('Chest Press', 'machine'),
            ex('Bench Press', 'free_weights'),
            ex('Push Up', 'bodyweight'),
            ex('Dips', 'bodyweight'),
            ex('Mystery'),
        ]);
        const onSavePlan = setup();
        fireEvent.click(chip('Göğüs'));
        fireEvent.click(chip('Makine'));
        fireEvent.click(chip('Serbest Ağırlık'));
        fireEvent.click(generate());
        await screen.findByText('Chest Press');
        for (const name of ['Push Up', 'Dips', 'Mystery']) expect(screen.queryByText(name)).toBeNull();
        const note = screen.getByTestId('dropped-equipment-note').textContent;
        expect(note).toContain('Seçmediğiniz ekipman türlerini kullanan 2 egzersiz plandan çıkarıldı.');
        expect(note).toContain('Ekipman türü belirlenemeyen 1 egzersiz plandan çıkarıldı.');
        expect(screen.getAllByTestId('equipment-badge').map((b) => b.textContent)).toEqual(['Makine', 'Serbest Ağırlık']);
        fireEvent.click(screen.getByRole('button', { name: 'Bu Planı Kaydet' }));
        expect(onSavePlan.mock.calls[0][0].map((e: { name: string }) => e.name)).toEqual(['Chest Press', 'Bench Press']);
    });

    it('applies the muscle and equipment filters to the same plan', async () => {
        ai.generateWorkoutPlan.mockResolvedValueOnce([
            ex('Chest Press', 'machine', 'Göğüs'),
            ex('Leg Press', 'machine', 'Bacak'),
            ex('Pike Push Up', 'bodyweight', 'Omuz'),
        ]);
        setup();
        for (const c of ['Göğüs', 'Omuz', 'Makine']) fireEvent.click(chip(c));
        fireEvent.click(generate());
        await screen.findByText('Chest Press');
        expect(screen.getByTestId('dropped-note').textContent).toContain('1 egzersiz');
        expect(screen.getByTestId('dropped-equipment-note').textContent).toContain('1 egzersiz');
        expect(screen.getByText(/egzersiz içermiyor: Omuz/)).toBeTruthy();
    });

    it('an entirely incompatible plan is an error with nothing to save; retry works', async () => {
        ai.generateWorkoutPlan.mockResolvedValueOnce([ex('Push Up', 'bodyweight'), ex('Mystery', 'cable')]);
        setup();
        fireEvent.click(chip('Göğüs'));
        fireEvent.click(chip('Serbest Ağırlık'));
        fireEvent.click(generate());
        await screen.findByText(/Plan seçilen ekipman türlerine uymadı/);
        expect(screen.queryByText('Sizin İçin Oluşturulan Plan')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Bu Planı Kaydet' })).toBeNull();
        expect(pressed(EQUIPMENT)).toEqual(['Serbest Ağırlık']);
        fireEvent.click(generate());
        await screen.findByText('Bench Press');
        expect(screen.queryByText(/uymadı/)).toBeNull();
    });

    it('the plan keeps the choices it was generated with', async () => {
        setup();
        fireEvent.click(chip('Makine'));
        fireEvent.click(chip('Serbest Ağırlık'));
        fireEvent.click(generate());
        await screen.findByText('Bench Press');
        const details = () => screen.getByTestId('plan-details').textContent;
        const before = details();
        expect(before).toContain('Ekipman: Makine + Serbest Ağırlık');
        expect(before).toContain('3 gün / hafta • 45 dakika / antrenman');

        fireEvent.click(chip('Tümü'));
        const [frequency, duration] = screen.getAllByRole('combobox');
        fireEvent.change(frequency, { target: { value: '5 gün' } });
        fireEvent.change(duration, { target: { value: '2 saat' } });
        expect(summary()).toContain('Tümü');
        expect(details()).toBe(before);
    });
});
