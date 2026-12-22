// Speech input and output for the AI chat. Android: the system speech services
// through Capacitor plugins (the WebView has no SpeechRecognition). Web: the
// browser's Web Speech API where it exists. Only the recognised text goes to
// the app; the audio is handled by the phone's or browser's speech service.

import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

const isNative = Capacitor.isNativePlatform();
const LANG = 'tr-TR';

export type SpeechErrorKind = 'denied' | 'blocked' | 'no-speech' | 'network' | 'busy' | 'unavailable';

const MESSAGES: Record<SpeechErrorKind, string> = {
    denied: 'Mikrofon izni verilmedi. Konuşmak için tekrar deneyip izin verebilir ya da yazabilirsiniz.',
    blocked: "Mikrofon izni kapalı. Konuşmak için Ayarlar'dan Gym Buddy'ye mikrofon izni verin.",
    'no-speech': 'Ses anlaşılamadı. Mikrofona dokunup tekrar deneyin.',
    network: 'Ses tanıma için internet bağlantısı gerekiyor.',
    busy: 'Ses tanıma şu an yanıt vermiyor. Biraz sonra tekrar deneyin ya da yazın.',
    unavailable: 'Bu cihazda ses tanıma kullanılamıyor. Mesajınızı yazabilirsiniz.',
};

export class SpeechError extends Error {
    constructor(readonly kind: SpeechErrorKind) {
        super(MESSAGES[kind]);
        this.name = 'SpeechError';
    }
}

/** Maps the plugin's / browser's error text to something the user can act on. */
export function speechErrorKind(message: string): SpeechErrorKind {
    if (/no match|no speech|no-speech|didn't understand|aborted|client side/i.test(message)) return 'no-speech';
    if (/network/i.test(message)) return 'network';
    if (/server|busy|audio/i.test(message)) return 'busy';
    if (/permission|not-allowed/i.test(message)) return 'denied';
    return 'unavailable';
}

interface WebRecognition {
    lang: string;
    interimResults: boolean;
    maxAlternatives: number;
    onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
}
const webRecognition = (): (new () => WebRecognition) | undefined => {
    if (typeof window === 'undefined') return undefined;
    const w = window as unknown as Record<string, new () => WebRecognition>;
    return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export async function speechInputAvailable(): Promise<boolean> {
    if (!isNative) return webRecognition() !== undefined;
    try {
        return (await SpeechRecognition.available()).available;
    } catch {
        return false;
    }
}

async function ensureMicrophone(): Promise<void> {
    let state = (await SpeechRecognition.checkPermissions()).speechRecognition;
    if (state !== 'granted') state = (await SpeechRecognition.requestPermissions()).speechRecognition;
    if (state === 'granted') return;
    // 'denied' after asking: Android no longer shows the dialog.
    throw new SpeechError(state === 'denied' ? 'blocked' : 'denied');
}

let activeWeb: WebRecognition | null = null;

/** Listens for one utterance and returns its text. Throws SpeechError. */
export async function listenOnce(): Promise<string> {
    await stopSpeaking();
    let text: string | undefined;
    if (isNative) {
        await ensureMicrophone();
        try {
            const res = await SpeechRecognition.start({ language: LANG, maxResults: 1, partialResults: false, popup: false });
            text = res.matches?.[0];
        } catch (e) {
            throw new SpeechError(speechErrorKind(e instanceof Error ? e.message : String(e)));
        }
    } else {
        const Recognition = webRecognition();
        if (!Recognition) throw new SpeechError('unavailable');
        text = await new Promise<string>((resolve, reject) => {
            const r = new Recognition();
            activeWeb = r;
            let heard = '';
            r.lang = LANG;
            r.interimResults = false;
            r.maxAlternatives = 1;
            r.onresult = (e) => (heard = e.results[0][0].transcript);
            r.onerror = (e) => reject(new SpeechError(speechErrorKind(e.error)));
            r.onend = () => {
                activeWeb = null;
                resolve(heard);
            };
            r.start();
        });
    }
    if (!text?.trim()) throw new SpeechError('no-speech');
    return text.trim();
}

/** Ends the current utterance; what was heard so far is still returned. */
export function stopListening(): void {
    // Not awaited: the Android plugin never settles the promise of stop().
    if (isNative) SpeechRecognition.stop().catch(() => undefined);
    else activeWeb?.stop();
}

/** Longest text read aloud (Android refuses more than 4000 characters). */
export const MAX_SPOKEN_CHARS = 1500;

/** Chat reply → plain sentences: no data cards, tags, Markdown or emoji. */
export function toSpokenText(reply: string): string {
    const plain = reply
        .replace(/:::DATA[\s\S]*?(:::|$)/g, ' ')
        .replace(/\[PROGRAM_KAYDEDILEBILIR\]/g, ' ')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, ' ')
        .replace(/^\s*(#{1,6}|[-*+>])\s+/gm, '')
        .replace(/[*_`~|#]/g, ' ')
        .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
        .replace(/([^\s.!?:;,])[ \t]*\n+/g, '$1. ')
        .replace(/\s+/g, ' ')
        .trim();
    if (plain.length <= MAX_SPOKEN_CHARS) return plain;
    const cut = plain.slice(0, MAX_SPOKEN_CHARS);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    return `${end > 200 ? cut.slice(0, end + 1) : cut} Devamını ekranda okuyabilirsin.`;
}

/** Reads a reply aloud. Failing to speak is not an error: the text is on screen. */
export async function speak(reply: string): Promise<void> {
    const text = toSpokenText(reply);
    if (!text) return;
    if (isNative) {
        await TextToSpeech.speak({ text, lang: LANG, rate: 1 }).catch(() => undefined);
        return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
}

export async function stopSpeaking(): Promise<void> {
    if (isNative) await TextToSpeech.stop().catch(() => undefined);
    else if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}
