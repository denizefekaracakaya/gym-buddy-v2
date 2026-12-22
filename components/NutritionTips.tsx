import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { sendChatMessage, getErrorMessage } from '../services/geminiService';
import type { ChatMessage, UserProfile, AiCardData } from '../types';
import Card from './shared/Card';
import AiNotice, { aiAvailable } from './shared/AiNotice';
import { parseChatCard } from '../lib/aiParse';
import { renderSafeMarkdown } from '../lib/markdown';
import { openAppSettings } from '../services/native';
import { SpeechError, listenOnce, speak, speechInputAvailable, stopListening, stopSpeaking } from '../services/speech';

interface AiBuddyChatProps {
    onSaveWorkout: (text: string) => Promise<void>;
    userProfile?: UserProfile;
    isLoggedIn: boolean;
    onLoginRedirect: () => void;
}

const VOICE_KEY = 'gym_buddy_voice_chat';
const readVoiceMode = (): boolean => {
    try {
        return localStorage.getItem(VOICE_KEY) === '1';
    } catch {
        return false;
    }
};

const RenderAiCard: React.FC<{ data: AiCardData }> = ({ data }) => {
    if (data.type === 'nutrition') {
        return (
            <div className="mt-3 mb-2 bg-slate-800 rounded-xl p-4 border border-slate-700 shadow-lg w-full max-w-sm">
                <div className="flex items-center gap-2 mb-3">
                    <div className="p-2 bg-green-500/20 rounded-lg">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" />
                        </svg>
                    </div>
                    <h4 className="font-bold text-white text-lg">{data.title}</h4>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-slate-900/50 p-2 rounded-lg text-center">
                        <div className="text-2xl font-bold text-white">{data.calories}</div>
                        <div className="text-xs text-slate-400">kcal</div>
                    </div>
                    <div className="space-y-1">
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-400">Protein</span>
                            <span className="text-blue-400 font-medium">{data.protein}g</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-400">Karb</span>
                            <span className="text-yellow-400 font-medium">{data.carbs}g</span>
                        </div>
                         <div className="flex justify-between text-sm">
                            <span className="text-slate-400">Yağ</span>
                            <span className="text-red-400 font-medium">{data.fat}g</span>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (data.type === 'exercise') {
        return (
             <div className="mt-3 mb-2 bg-slate-800 rounded-xl p-4 border border-slate-700 shadow-lg w-full max-w-sm">
                <div className="flex items-center gap-2 mb-3">
                    <div className="p-2 bg-blue-500/20 rounded-lg">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                             <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                        </svg>
                    </div>
                    <h4 className="font-bold text-white text-lg">{data.title}</h4>
                </div>
                <div className="space-y-2">
                    <div className="flex items-center justify-between p-2 bg-slate-900/50 rounded-lg">
                        <span className="text-slate-400 text-sm">Zorluk</span>
                        <span className={`text-xs font-bold px-2 py-1 rounded ${
                            data.difficulty === 'Easy' ? 'bg-green-500/20 text-green-400' :
                            data.difficulty === 'Medium' ? 'bg-yellow-500/20 text-yellow-400' :
                            'bg-red-500/20 text-red-400'
                        }`}>{data.difficulty}</span>
                    </div>
                    <div className="flex items-center justify-between p-2 bg-slate-900/50 rounded-lg">
                        <span className="text-slate-400 text-sm">Kas Grubu</span>
                        <span className="text-white text-sm font-medium">{data.muscleGroup}</span>
                    </div>
                     <div className="flex items-center justify-between p-2 bg-slate-900/50 rounded-lg">
                        <span className="text-slate-400 text-sm">Ekipman</span>
                        <span className="text-white text-sm font-medium">{data.equipment}</span>
                    </div>
                </div>
            </div>
        )
    }

    return null;
}

const AiBuddyChat: React.FC<AiBuddyChatProps> = ({ onSaveWorkout, userProfile, isLoggedIn, onLoginRedirect }) => {
    const userName = isLoggedIn && userProfile?.name ? userProfile.name.split(' ')[0] : undefined;
    const greeting: ChatMessage = useMemo(
        () => ({
            role: 'model',
            text: userName
                ? `Merhaba, ${userName}! Ben senin kişisel AI Buddy'n. Sana nasıl yardımcı olabilirim?`
                : `Merhaba! Ben senin kişisel AI Buddy'n. Sana özel antrenman veya beslenme programı oluşturabilirim. Ne yapmak istersin?`,
        }),
        [userName],
    );
    const [messages, setMessages] = useState<ChatMessage[]>([greeting]);
    const [userInput, setUserInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [savingStates, setSavingStates] = useState<Record<number, 'idle' | 'saving' | 'saved' | 'error'>>({});
    const [saveErrors, setSaveErrors] = useState<Record<number, string>>({});
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const canUseAi = aiAvailable(isLoggedIn);

    // Voice: the microphone fills the message box; with "Sesli sohbet" on, what
    // was said is sent straight away and replies are read aloud.
    const [canListen, setCanListen] = useState(false);
    const [listening, setListening] = useState(false);
    const [voiceMode, setVoiceMode] = useState(readVoiceMode);
    const [voiceError, setVoiceError] = useState<SpeechError | null>(null);
    const mounted = useRef(true);
    const voiceRef = useRef(voiceMode);
    voiceRef.current = voiceMode;

    useEffect(() => {
        mounted.current = true;
        speechInputAvailable().then((ok) => mounted.current && setCanListen(ok));
        const quiet = () => {
            if (document.visibilityState === 'hidden') stopSpeaking();
        };
        document.addEventListener('visibilitychange', quiet);
        return () => {
            mounted.current = false;
            document.removeEventListener('visibilitychange', quiet);
            stopSpeaking();
            stopListening();
        };
    }, []);

    const toggleVoiceMode = () => {
        const next = !voiceMode;
        setVoiceMode(next);
        if (!next) stopSpeaking();
        try {
            localStorage.setItem(VOICE_KEY, next ? '1' : '0');
        } catch {
            // The choice then lasts until the app is closed.
        }
    };

    // Reset the conversation when the user changes (login/logout).
    useEffect(() => {
        setMessages([greeting]);
    }, [greeting]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, [messages, isLoading]);

    const handleSendMessage = useCallback(
        async (e?: React.FormEvent, spoken?: string) => {
            e?.preventDefault();
            const text = (spoken ?? userInput).trim();
            if (!text || isLoading || !canUseAi) return;

            stopSpeaking();
            const lowerCaseText = text.toLocaleLowerCase('tr-TR');
            const withUser: ChatMessage[] = [...messages, { role: 'user', text }];
            setMessages(withUser);
            setUserInput('');

            if (lowerCaseText.includes('yağ oranım') || lowerCaseText.includes('vücut yağımı hesapla') || lowerCaseText.includes('vücut yağı')) {
                setMessages((prev) => [
                    ...prev,
                    {
                        role: 'model',
                        text: "Elbette! Vücut yağ oranını hesaplamak için menüdeki 'Vücut Yağı' bölümünü kullanabilirsin. Gerekli bilgileri profilinde doldurduğundan emin olmayı unutma!",
                    },
                ]);
                return;
            }

            setIsLoading(true);
            try {
                const reply = await sendChatMessage(withUser, userName);
                setMessages((prev) => [...prev, { role: 'model', text: reply || 'Yanıt alınamadı.' }]);
                if (reply && voiceRef.current && mounted.current && document.visibilityState !== 'hidden') speak(reply);
            } catch (error) {
                setMessages((prev) => [...prev, { role: 'model', text: getErrorMessage(error) }]);
            } finally {
                setIsLoading(false);
            }
        },
        [userInput, isLoading, canUseAi, messages, userName],
    );

    const handleMicrophone = async () => {
        if (listening) {
            stopListening();
            return;
        }
        setVoiceError(null);
        setListening(true);
        try {
            const heard = await listenOnce();
            if (!mounted.current) return;
            if (voiceRef.current) handleSendMessage(undefined, heard);
            else setUserInput((prev) => `${prev.trim()} ${heard}`.trim().slice(0, 4000));
        } catch (err) {
            if (mounted.current) setVoiceError(err instanceof SpeechError ? err : new SpeechError('unavailable'));
        } finally {
            if (mounted.current) setListening(false);
        }
    };

    const handleSaveClick = async (text: string, index: number) => {
        setSavingStates((prev) => ({ ...prev, [index]: 'saving' }));
        try {
            const cleanText = text.replace(/:::DATA[\s\S]*?:::/g, '').replace('[PROGRAM_KAYDEDILEBILIR]', '').trim();
            await onSaveWorkout(cleanText);
            setSavingStates((prev) => ({ ...prev, [index]: 'saved' }));
        } catch (error) {
            setSavingStates((prev) => ({ ...prev, [index]: 'error' }));
            setSaveErrors((prev) => ({ ...prev, [index]: getErrorMessage(error) }));
        }
    };

    return (
        <div className="animate-fade-in max-w-4xl mx-auto flex flex-col chat-container">
            <Card className="flex-grow flex flex-col overflow-hidden !p-4 sm:!p-6">
                <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-700 pb-3">
                    <h2 className="text-2xl font-bold text-white">AI Buddy</h2>
                    {canListen && canUseAi && (
                        <button
                            type="button"
                            aria-pressed={voiceMode}
                            onClick={toggleVoiceMode}
                            className={`min-h-[40px] rounded-full px-3 text-xs font-semibold ${voiceMode ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300'}`}
                        >
                            Sesli sohbet: {voiceMode ? 'Açık' : 'Kapalı'}
                        </button>
                    )}
                </div>
                <div className="flex-grow overflow-y-auto pr-2 -mr-2 space-y-4 overscroll-contain" aria-live="polite">
                    {messages.map((msg, index) => {
                        const { cleanText, cardData } =
                            msg.role === 'model' ? parseChatCard(msg.text) : { cleanText: msg.text, cardData: null as AiCardData | null };

                        return (
                            <div key={index} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                                <div
                                    className={`max-w-[85%] lg:max-w-2xl px-4 py-3 rounded-2xl shadow break-words ${
                                        msg.role === 'user' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-slate-700 text-slate-200 rounded-bl-none'
                                    }`}
                                >
                                    {msg.role === 'user' ? (
                                        <p className="whitespace-pre-wrap">{cleanText}</p>
                                    ) : (
                                        <div
                                            className="prose prose-sm prose-invert prose-p:my-1 prose-li:my-0 max-w-none"
                                            dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(cleanText) }}
                                        />
                                    )}
                                </div>

                                {cardData && <RenderAiCard data={cardData} />}

                                {msg.role === 'model' && msg.text.includes('[PROGRAM_KAYDEDILEBILIR]') && (
                                    <div className="mt-2">
                                        <button
                                            onClick={() => handleSaveClick(msg.text, index)}
                                            disabled={savingStates[index] === 'saving' || savingStates[index] === 'saved'}
                                            className="px-3 py-2 min-h-[40px] text-xs font-medium rounded-full transition-colors duration-200 flex items-center gap-1.5 bg-slate-600/50 text-slate-300 hover:bg-slate-600/80 disabled:bg-slate-600/40 disabled:text-slate-400 disabled:cursor-not-allowed"
                                        >
                                            {savingStates[index] === 'saving'
                                                ? 'Kaydediliyor...'
                                                : savingStates[index] === 'saved'
                                                  ? 'Kaydedildi ✔'
                                                  : 'Programı Kaydet'}
                                        </button>
                                        {savingStates[index] === 'error' && <p className="text-xs text-red-400 mt-1">{saveErrors[index]}</p>}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {isLoading && (
                        <div className="flex justify-start">
                            <div className="px-4 py-3 rounded-2xl bg-slate-700 text-slate-200 rounded-bl-none" aria-label="Yanıt yazılıyor">
                                <div className="flex items-center space-x-1">
                                    <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                                    <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                                    <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce"></div>
                                </div>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>
                <AiNotice isLoggedIn={isLoggedIn} onLoginRedirect={onLoginRedirect} className="mt-3" />
                <form onSubmit={handleSendMessage} className="mt-4 border-t border-slate-700 pt-4">
                    {listening && (
                        <p className="mb-2 text-sm text-blue-300" role="status">
                            Dinliyorum… {voiceMode ? 'Konuşmanız bitince gönderilir.' : 'Söyledikleriniz mesaj kutusuna yazılır.'}
                        </p>
                    )}
                    {voiceError && (
                        <div className="mb-2 flex items-center justify-between gap-3 text-sm text-amber-300" role="alert">
                            <span>{voiceError.message}</span>
                            {voiceError.kind === 'blocked' && (
                                <button type="button" onClick={() => openAppSettings()} className="shrink-0 min-h-[40px] rounded-lg bg-slate-700 px-3 text-xs font-semibold text-white">
                                    Ayarlara Git
                                </button>
                            )}
                        </div>
                    )}
                    <div className="flex items-center gap-2 sm:gap-3">
                        <input
                            type="text"
                            value={userInput}
                            onChange={(e) => setUserInput(e.target.value)}
                            placeholder="AI Buddy'e bir mesaj yazın..."
                            disabled={isLoading || listening || !canUseAi}
                            maxLength={4000}
                            enterKeyHint="send"
                            className="flex-grow min-w-0 bg-slate-800 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition disabled:opacity-50"
                        />
                        {canListen && (
                            <button
                                type="button"
                                onClick={handleMicrophone}
                                disabled={isLoading || !canUseAi}
                                aria-pressed={listening}
                                aria-label={listening ? 'Dinlemeyi bitir' : 'Konuşarak yaz'}
                                className={`shrink-0 p-3 min-h-[48px] min-w-[48px] rounded-lg text-white disabled:opacity-50 ${listening ? 'bg-red-600 animate-pulse' : 'bg-slate-700 hover:bg-slate-600'}`}
                            >
                                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <rect x="9" y="3" width="6" height="11" rx="3" />
                                    <path d="M5 11a7 7 0 0014 0M12 18v3" />
                                </svg>
                            </button>
                        )}
                        <button
                            type="submit"
                            disabled={isLoading || listening || !userInput.trim() || !canUseAi}
                            aria-label="Gönder"
                            className="bg-blue-600 text-white font-bold p-3 min-h-[48px] min-w-[48px] rounded-lg hover:bg-blue-500 disabled:bg-blue-400/50 disabled:cursor-not-allowed transition-colors duration-300"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 rotate-90" fill="currentColor" viewBox="0 0 20 20">
                                <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.428A1 1 0 0010 16.171V11.18l4.472-4.472a1 1 0 00-1.414-1.414L10 8.586V3.553z" />
                            </svg>
                        </button>
                    </div>
                </form>
            </Card>
        </div>
    );
};

export default AiBuddyChat;
