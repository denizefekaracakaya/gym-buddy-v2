import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../services/supabase', () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: 'user-token' } }, error: null }) },
}));

import { AI_PROXY_URL, generateWorkoutPlan } from '../services/geminiService';

afterEach(() => vi.unstubAllGlobals());

it.each([[[]], [['machine']], [['machine', 'free_weights']]] as ('machine' | 'free_weights')[][][])(
    'sends equipmentTypes %j in one authenticated proxy request, without the legacy field',
    async (equipmentTypes) => {
        const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ result: { exercises: [] } })));
        vi.stubGlobal('fetch', fetchMock);
        await generateWorkoutPlan(['Göğüs', 'Omuz'], equipmentTypes, '3 gün', '45 dakika');
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe(AI_PROXY_URL);
        expect(new Headers(init.headers).get('Authorization')).toBe('Bearer user-token');
        expect(JSON.parse(init.body as string)).toEqual({
            task: 'workoutPlan',
            input: { muscleGroups: ['Göğüs', 'Omuz'], equipmentTypes, frequency: '3 gün', duration: '45 dakika' },
        });
    },
);
