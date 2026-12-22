import React, { useMemo } from 'react';
import type { WorkoutSession } from '../types';
import { MUSCLES, MUSCLE_LABELS, loadLevel, muscleLoad, type LoadLevel, type Muscle } from '../lib/muscleMap';

// Original line art (100 × 200 per figure). Only the left half is drawn; the
// right half is its mirror image.

const FILL: Record<LoadLevel, string> = { 0: '#334155', 1: '#1d4ed8', 2: '#f59e0b', 3: '#ef4444' };
const LEGEND: [LoadLevel, string][] = [
    [0, 'Çalışılmadı'],
    [1, '5 setten az'],
    [2, '5–9 set'],
    [3, '10+ set'],
];

const BODY = [
    // neck + torso
    'M50 25 L45 25 L44 32 L31 37 L29 48 L34 62 L36 78 L34 96 L36 104 L50 106 Z',
    // arm
    'M31 37 L25 41 L22 55 L19 70 L15 86 L12 99 L16 101 L21 90 L26 74 L30 58 L32 46 Z',
    // leg
    'M35 101 L33 120 L35 142 L34 160 L38 184 L36 193 L45 193 L45 180 L47 160 L46 142 L49.5 112 L49.5 104 Z',
];

const FRONT: [Muscle, string][] = [
    ['traps', 'M45 28 L44 33 L36 36 L49.5 36 L49.5 28 Z'],
    ['shoulders', 'M35 37.5 L27 41 L24.5 50 L30 50 L34 44 Z'],
    ['chest', 'M36 38.5 L49 38.5 L49 54 L40 55 L34 50 L35 44 Z'],
    ['biceps', 'M24.3 52 L30 52 L28 65 L22 65 Z'],
    ['forearms', 'M21.5 67.5 L27 67.5 L22.5 82 L17 88 L15 88 Z'],
    ['abs', 'M41 57 L49 56 L49 95 L42 91 L40 72 Z'],
    ['quads', 'M36 105 L48.5 110 L45.5 138 L37 138 L34.5 120 Z'],
    ['calves', 'M36.5 148 L44.5 148 L44 172 L39 172 L36 160 Z'],
];
const BACK: [Muscle, string][] = [
    ['traps', 'M45 28 L44 33 L36 36 L42 46 L49.5 58 L49.5 28 Z'],
    ['shoulders', 'M34 37.5 L27 41 L24.5 50 L30 50 L37 43 Z'],
    ['triceps', 'M24.3 52 L30 52 L28 65 L22 65 Z'],
    ['forearms', 'M21.5 67.5 L27 67.5 L22.5 82 L17 88 L15 88 Z'],
    ['back', 'M38 45 L49 60 L49 72 L39 74 L36 64 L32.5 51 Z'],
    ['lower_back', 'M39 76 L49 74 L49 91 L38 91 Z'],
    ['glutes', 'M36.5 93 L49 93 L49 109 L42 111 L35.5 106 Z'],
    ['hamstrings', 'M35.5 110 L42 113.5 L48 112 L45.5 140 L37 140 L34.5 122 Z'],
    ['calves', 'M36 146 L45 146 L45.5 160 L43.5 172 L39 172 L35.5 160 Z'],
];

const Figure: React.FC<{ label: string; shapes: [Muscle, string][]; level: (m: Muscle) => LoadLevel }> = ({ label, shapes, level }) => {
    const half = (
        <>
            {BODY.map((d) => (
                <path key={d} d={d} fill="#1e293b" stroke="#1e293b" strokeWidth={2} strokeLinejoin="round" />
            ))}
            {shapes.map(([m, d]) => (
                <path key={m} d={d} fill={FILL[level(m)]} stroke="#0f172a" strokeWidth={0.6} strokeLinejoin="round" data-muscle={m} data-level={level(m)} />
            ))}
        </>
    );
    return (
        <figure className="flex-1 min-w-0 text-center">
            <svg viewBox="0 0 100 200" className="mx-auto h-64 w-full" aria-hidden="true">
                <ellipse cx="50" cy="14" rx="9" ry="11.5" fill="#1e293b" />
                <g>{half}</g>
                <g transform="translate(100 0) scale(-1 1)">{half}</g>
            </svg>
            <figcaption className="text-xs text-slate-400">{label}</figcaption>
        </figure>
    );
};

const nf = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

/** Muscles worked in the last 7 days, coloured by working sets, with the same data as text. */
const MuscleMap: React.FC<{ sessions: WorkoutSession[]; today: Date }> = ({ sessions, today }) => {
    const load = useMemo(() => muscleLoad(sessions, today), [sessions, today]);
    const worked = MUSCLES.filter((m) => load.sets[m]).sort((a, b) => load.sets[b]! - load.sets[a]!);
    const level = (m: Muscle) => loadLevel(load.sets[m]);

    if (worked.length === 0 && load.unmapped.length === 0) {
        return <p className="mt-3 text-sm text-slate-400">Son 7 günde tekrar girilmiş set yok. Antrenmanı bitirmeden önce tekrarları girerseniz harita dolar.</p>;
    }
    return (
        <div className="mt-4" data-testid="muscle-map">
            <div className="flex gap-2">
                <Figure label="Ön" shapes={FRONT} level={level} />
                <Figure label="Arka" shapes={BACK} level={level} />
            </div>
            <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
                {LEGEND.map(([l, text]) => (
                    <li key={l} className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ backgroundColor: FILL[l] }} />
                        {text}
                    </li>
                ))}
            </ul>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm" aria-label="Kaslara göre set sayısı">
                {worked.map((m) => (
                    <li key={m} className="flex justify-between gap-2 border-b border-slate-800 py-1">
                        <span className="text-slate-300">{MUSCLE_LABELS[m]}</span>
                        <span className="text-white tabular-nums">{nf.format(load.sets[m]!)} set</span>
                    </li>
                ))}
            </ul>
            {load.unmapped.length > 0 && (
                <p className="mt-3 text-xs text-slate-400 break-words">Haritaya yerleştirilemeyen egzersizler: {load.unmapped.join(', ')}.</p>
            )}
            <p className="mt-2 text-[11px] text-slate-500">
                Kaslar egzersiz adından yaklaşık belirlenir. Yardımcı kaslar yarım set sayılır; renkler bir antrenman önerisi değildir.
            </p>
        </div>
    );
};

export default MuscleMap;
