// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const ai = vi.hoisted(() => ({ sendChatMessage: vi.fn() }));
const voice = vi.hoisted(() => ({ listenOnce: vi.fn(), speak: vi.fn(), available: true }));
vi.mock('../services/geminiService', async (orig) => ({ ...(await orig<object>()), sendChatMessage: ai.sendChatMessage }));
vi.mock('../services/speech', async (orig) => ({
    ...(await orig<object>()),
    listenOnce: voice.listenOnce,
    speak: voice.speak,
    speechInputAvailable: async () => voice.available,
}));

import AiBuddyChat from '../components/NutritionTips';
import WeeklySchedule from '../components/WeeklySchedule';
import WeekProgress from '../components/WeekProgress';
import { SpeechError, speechErrorKind, toSpokenText, MAX_SPOKEN_CHARS } from '../services/speech';
import type { WeeklyPlan } from '../lib/weeklyPlan';
import type { WorkoutSession } from '../types';

beforeEach(() => {
    localStorage.clear();
    voice.available = true;
    voice.listenOnce.mockReset();
    voice.speak.mockReset();
    ai.sendChatMessage.mockReset().mockResolvedValue('Harika!');
    Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);
const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('WeeklySchedule', () => {
    const onCreatePlan = vi.fn();
    const onOpenNotebook = vi.fn();
    const Harness: React.FC<{ initial?: WeeklyPlan }> = ({ initial = {} }) => {
        const [plan, setPlan] = React.useState(initial);
        return (
            <WeeklySchedule plan={plan} onChange={setPlan} todayKey="2026-12-22" notebookCategories={['Göğüs + Triceps']} onOpenNotebook={onOpenNotebook} onCreatePlan={onCreatePlan} />
        );
    };
    it('opens on today, edits a day and sends its groups to the planner', () => {
        render(<Harness />);
        expect(screen.getByTestId('schedule-day').textContent).toContain('Salı (bugün): henüz planlanmadı');
        fireEvent.click(button('Düzenle'));
        fireEvent.click(button(/Bilek$/));
        fireEvent.click(button('Bitti'));
        fireEvent.click(button('Bu gün için plan oluştur'));
        expect(onCreatePlan).toHaveBeenCalledWith(['Bilek']);
        fireEvent.click(button('Pazartesi: dinlenme'));
        expect(screen.getByTestId('schedule-day').textContent).toContain('dinlenme günü');
    });
    it('opens the notebook tab by its stored name', () => {
        render(<Harness initial={{ '2': ['Göğüs', 'Triceps'] }} />);
        fireEvent.click(button('Not defterinde aç'));
        expect(onOpenNotebook).toHaveBeenCalledWith('Göğüs + Triceps');
    });
});

describe('WeekProgress', () => {
    it('shows totals and the map', () => {
        const sessions = [
            { id: '1', completedAt: new Date('2026-12-22T18:00:00').toISOString(), category: 'Göğüs', exercises: [{ name: 'Bench Press', sets: [{ weight: '60', reps: '10' }] }] },
        ] as unknown as WorkoutSession[];
        const { container } = render(<WeekProgress sessions={sessions} todayKey="2026-12-22" />);
        expect(screen.getByTestId('week-volume').textContent).toContain('600 kg');
        fireEvent.click(button(/kas haritasını göster/));
        expect(container.querySelector('[data-muscle="chest"]')?.getAttribute('data-level')).toBe('1');
        expect(container.querySelector('[data-muscle="quads"]')?.getAttribute('data-level')).toBe('0');
    });
    it('has empty states', () => {
        render(<WeekProgress sessions={[]} todayKey="2026-12-22" />);
        expect(screen.getByText(/tamamlanmış antrenman yok/)).toBeTruthy();
        fireEvent.click(button(/kas haritasını göster/));
        expect(screen.getByText(/tekrar girilmiş set yok/)).toBeTruthy();
    });
});

describe('voice chat', () => {
    const chat = async () => {
        render(<AiBuddyChat onSaveWorkout={async () => undefined} isLoggedIn onLoginRedirect={() => undefined} />);
        await act(async () => undefined);
    };
    it('only fills the message box while "Sesli sohbet" is off', async () => {
        voice.listenOnce.mockResolvedValue('bugün ne çalışayım');
        await chat();
        await act(async () => void fireEvent.click(button('Konuşarak yaz')));
        expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('bugün ne çalışayım');
        expect(ai.sendChatMessage).not.toHaveBeenCalled();
    });
    it('sends and reads the reply aloud when it is on', async () => {
        voice.listenOnce.mockResolvedValue('selam');
        await chat();
        fireEvent.click(button(/Sesli sohbet: Kapalı/));
        await act(async () => void fireEvent.click(button('Konuşarak yaz')));
        await waitFor(() => expect(voice.speak).toHaveBeenCalledWith('Harika!'));
        expect(ai.sendChatMessage).toHaveBeenCalledTimes(1);
    });
    it('offers settings when the permission is blocked, and hides the microphone when unsupported', async () => {
        voice.listenOnce.mockRejectedValue(new SpeechError('blocked'));
        await chat();
        await act(async () => void fireEvent.click(button('Konuşarak yaz')));
        expect(button('Ayarlara Git')).toBeTruthy();
        cleanup();
        voice.available = false;
        await chat();
        expect(screen.queryByRole('button', { name: 'Konuşarak yaz' })).toBeNull();
    });
    it('maps plugin errors and cleans text for speech', () => {
        expect(['No match', 'Network timeout', 'Insufficient permissions', 'RecognitionService busy', 'xyz'].map(speechErrorKind)).toEqual(['no-speech', 'network', 'denied', 'busy', 'unavailable']);
        expect(toSpokenText('## Plan 💪\n- **Squat** 3 set\n- [Link](https://x.y)\n:::DATA {"a":1}:::\n[PROGRAM_KAYDEDILEBILIR]')).toBe('Plan. Squat 3 set. Link.');
        expect(toSpokenText('Bir cümle. '.repeat(400)).length).toBeLessThan(MAX_SPOKEN_CHARS + 60);
    });
});
