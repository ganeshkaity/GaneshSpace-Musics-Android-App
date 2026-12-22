"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, MicOff, Search, X } from 'lucide-react';
import { useMusicPlayer } from '../../context/MusicPlayerContext';
import { isCapacitorAndroid } from '../../lib/native/capacitorApiShim';
import { NativeMusicPlayer } from '../../lib/native/nativeMusicPlayer';

const VOICE_LANG_OPTIONS = [
  { code: 'en-IN', label: 'Auto / IN' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'bn-IN', label: 'Bengali' },
  { code: 'en-US', label: 'English' },
];

export default function VoiceSearchModal({ isOpen, onClose, onResult }) {
  const { pauseForVoiceInput, resumeAfterVoiceInput } = useMusicPlayer();
  const [mounted, setMounted] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(true);
  const [transcript, setTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [voiceLang, setVoiceLang] = useState('en-IN');

  const recognitionRef = useRef(null);
  const nativeHandlesRef = useRef([]);
  const speechHoldTimerRef = useRef(null);
  const submittedRef = useRef(false);
  const switchingLangRef = useRef(false);
  const onResultRef = useRef(onResult);
  const onCloseRef = useRef(onClose);
  const pauseAudioRef = useRef(pauseForVoiceInput);
  const resumeAudioRef = useRef(resumeAfterVoiceInput);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    onResultRef.current = onResult;
    onCloseRef.current = onClose;
    pauseAudioRef.current = pauseForVoiceInput;
    resumeAudioRef.current = resumeAfterVoiceInput;
  }, [onResult, onClose, pauseForVoiceInput, resumeAfterVoiceInput]);

  const stopRecognition = useCallback(() => {
    if (speechHoldTimerRef.current) {
      clearTimeout(speechHoldTimerRef.current);
      speechHoldTimerRef.current = null;
    }
    if (isCapacitorAndroid()) {
      nativeHandlesRef.current.forEach((h) => {
        try {
          h?.remove?.();
        } catch {}
      });
      nativeHandlesRef.current = [];
      NativeMusicPlayer.stopNativeVoiceSearch().catch(() => {});
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onsoundstart = null;
        rec.onsoundend = null;
        rec.onspeechstart = null;
        rec.onspeechend = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setListening(false);
    setSpeaking(false);
  }, []);

  const markSpeakingActive = useCallback((durationMs = 750) => {
    setSpeaking(true);
    if (speechHoldTimerRef.current) clearTimeout(speechHoldTimerRef.current);
    speechHoldTimerRef.current = setTimeout(() => {
      setSpeaking(false);
      speechHoldTimerRef.current = null;
    }, durationMs);
  }, []);

  const startListening = useCallback(
    async (langCode) => {
      if (typeof window === 'undefined') return;

      // On Capacitor Android, use native SpeechRecognizer (Android System WebView's
      // webkitSpeechRecognition fails with "not-allowed" even when RECORD_AUDIO is granted).
      if (isCapacitorAndroid()) {
        stopRecognition();
        submittedRef.current = false;
        setSupported(true);
        setErrorMsg('');
        setTranscript('');

        try {
          const permRes = await NativeMusicPlayer.requestMicrophonePermission();
          if (permRes?.status !== 'granted') {
            setListening(false);
            setErrorMsg('Microphone permission denied. Please allow mic access in Android App Settings and try again.');
            return;
          }
        } catch {
          setListening(false);
          setErrorMsg('Unable to request microphone permission. Please allow mic access in App Settings.');
          return;
        }

        pauseAudioRef.current?.();

        const bindNative = (evtName, fn) =>
          NativeMusicPlayer.addListener(evtName, fn)
            .then((h) => {
              nativeHandlesRef.current.push(h);
            })
            .catch(() => {});

        await Promise.all([
          bindNative('voiceStateChanged', (evt) => {
            if (typeof evt?.listening === 'boolean') setListening(evt.listening);
            if (typeof evt?.speaking === 'boolean') setSpeaking(evt.speaking);
          }),
          bindNative('voiceSpeaking', (evt) => {
            if (evt?.speaking) markSpeakingActive(750);
          }),
          bindNative('voicePartialResult', (evt) => {
            if (evt?.text) {
              markSpeakingActive(850);
              setTranscript(String(evt.text));
            }
          }),
          bindNative('voiceFinalResult', (evt) => {
            const clean = String(evt?.text || '').trim();
            if (clean && !submittedRef.current) {
              submittedRef.current = true;
              setTranscript(clean);
              stopRecognition();
              resumeAudioRef.current?.();
              onResultRef.current?.(clean);
              onCloseRef.current?.();
            }
          }),
          bindNative('voiceError', (evt) => {
            const code = String(evt?.code || '');
            if (code === 'not-allowed') {
              setErrorMsg('Microphone permission denied. Please allow mic access in Android App Settings and try again.');
            } else if (code === 'no-speech') {
              setErrorMsg('No speech detected. Tap the mic and speak clearly.');
            } else if (code === 'audio-capture') {
              setErrorMsg('No microphone detected on this device.');
            } else if (code === 'network') {
              setErrorMsg('Network error during voice recognition. Please try again.');
            } else if (code !== 'busy') {
              setErrorMsg('Could not capture voice right now. Please try again.');
            }
            setListening(false);
            if (!switchingLangRef.current) {
              resumeAudioRef.current?.();
            }
          }),
        ]);

        try {
          await NativeMusicPlayer.startNativeVoiceSearch({ lang: langCode || voiceLang || 'en-IN' });
          setListening(true);
        } catch (err) {
          setErrorMsg(err?.message || 'Unable to start native voice recognition.');
          setListening(false);
          resumeAudioRef.current?.();
        }
        return;
      }

      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        setSupported(false);
        setListening(false);
        setErrorMsg('Voice recognition is not supported on this browser.');
        return;
      }

      stopRecognition();
      submittedRef.current = false;
      setSupported(true);
      setErrorMsg('');
      setTranscript('');

      pauseAudioRef.current?.();

      try {
        const rec = new SpeechRec();
        rec.lang = langCode || voiceLang || 'en-IN';
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;

        let latestText = '';

        rec.onstart = () => {
          setListening(true);
        };

        rec.onsoundstart = () => {
          markSpeakingActive(900);
        };

        rec.onspeechstart = () => {
          markSpeakingActive(1100);
        };

        rec.onspeechend = () => {
          setSpeaking(false);
        };

        rec.onsoundend = () => {
          setSpeaking(false);
        };

        rec.onresult = (event) => {
          markSpeakingActive(850);
          let fullText = '';
          let hasFinal = false;
          for (let i = 0; i < event.results.length; i += 1) {
            const res = event.results[i];
            if (res?.[0]?.transcript) {
              fullText += res[0].transcript;
            }
            if (res?.isFinal) hasFinal = true;
          }
          const clean = fullText.trim();
          latestText = clean;
          setTranscript(clean);

          if (hasFinal && clean && !submittedRef.current) {
            submittedRef.current = true;
            stopRecognition();
            resumeAudioRef.current?.();
            onResultRef.current?.(clean);
            onCloseRef.current?.();
          }
        };

        rec.onerror = (event) => {
          const code = event?.error || '';
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setErrorMsg('Microphone permission denied. Please allow mic access and try again.');
          } else if (code === 'no-speech') {
            setErrorMsg('No speech detected. Tap the mic and speak clearly.');
          } else if (code === 'audio-capture') {
            setErrorMsg('No microphone detected on this device.');
          } else if (code !== 'aborted') {
            setErrorMsg('Could not capture voice right now. Please try again.');
          }
          setListening(false);
          if (!switchingLangRef.current) {
            resumeAudioRef.current?.();
          }
        };

        rec.onend = () => {
          setListening(false);
          if (!switchingLangRef.current) {
            resumeAudioRef.current?.();
          }
          if (!submittedRef.current && latestText) {
            submittedRef.current = true;
            onResultRef.current?.(latestText);
            onCloseRef.current?.();
          }
        };

        recognitionRef.current = rec;
        rec.start();
        setListening(true);
      } catch {
        setErrorMsg('Unable to start microphone listening.');
        setListening(false);
        resumeAudioRef.current?.();
      }
    },
    [stopRecognition, markSpeakingActive, voiceLang]
  );

  useEffect(() => {
    if (!isOpen) {
      stopRecognition();
      setTranscript('');
      setErrorMsg('');
      return undefined;
    }

    switchingLangRef.current = false;
    startListening(voiceLang);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        stopRecognition();
        resumeAudioRef.current?.();
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopRecognition();
      if (!switchingLangRef.current) {
        resumeAudioRef.current?.();
      }
    };
  }, [isOpen, voiceLang, startListening, stopRecognition]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = transcript.trim();
    if (!clean) return;
    submittedRef.current = true;
    stopRecognition();
    resumeAudioRef.current?.();
    onResultRef.current?.(clean);
    onCloseRef.current?.();
  };

  if (!mounted || !isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={() => {
        stopRecognition();
        resumeAudioRef.current?.();
        onClose?.();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#151816] border border-white/15 p-6 shadow-2xl space-y-5 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black tracking-tight text-white">Voice Search</h3>
            <p className="text-xs text-neutral-400">
              {listening ? 'Listening... say a song, artist, or album' : 'Tap microphone to speak'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopRecognition();
              resumeAudioRef.current?.();
              onClose?.();
            }}
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            aria-label="Close voice search"
          >
            <X size={18} />
          </button>
        </div>

        {/* Interactive Mic Visualizer Button */}
        <div className="flex flex-col items-center justify-center py-4 space-y-4">
          <button
            type="button"
            onClick={() => {
              if (listening) {
                stopRecognition();
                resumeAudioRef.current?.();
              } else {
                startListening(voiceLang);
              }
            }}
            className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 cursor-pointer ${
              listening
                ? speaking
                  ? 'bg-[#1ed760] text-black shadow-[0_0_0_16px_rgba(30,215,96,0.22)] scale-[1.03]'
                  : 'bg-[#1ed760] text-black shadow-[0_0_0_10px_rgba(30,215,96,0.14)]'
                : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
            }`}
            title={listening ? 'Stop listening' : 'Start listening'}
            aria-label={listening ? 'Stop listening' : 'Start listening'}
          >
            {listening ? <Mic size={30} /> : <MicOff size={28} />}
          </button>

          {/* Light Sound Wave Equalizer Animation */}
          <div className="flex items-center justify-center gap-1.5 h-8" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5, 6].map((barIdx) => {
              const barHeights = [14, 22, 28, 32, 26, 20, 14];
              const idleHeights = [6, 9, 11, 12, 11, 9, 6];
              const h = listening ? (speaking ? barHeights[barIdx] : idleHeights[barIdx]) : 4;
              return (
                <span
                  key={barIdx}
                  className={`w-1 rounded-full transition-all duration-300 origin-center ${
                    listening
                      ? speaking
                        ? 'bg-[#1ed760]'
                        : 'bg-[#1ed760]/45'
                      : 'bg-white/20'
                  }`}
                  style={{
                    height: `${h}px`,
                    animation: listening
                      ? `${speaking ? 'gsVoiceWaveActive' : 'gsVoiceWaveIdle'} ${
                          speaking ? 0.55 + (barIdx % 3) * 0.14 : 1.4 + (barIdx % 2) * 0.25
                        }s ease-in-out ${(barIdx * 0.09).toFixed(2)}s infinite alternate`
                      : 'none',
                  }}
                />
              );
            })}
          </div>
          <style>{`
            @keyframes gsVoiceWaveActive {
              0% { transform: scaleY(0.35); opacity: 0.72; }
              100% { transform: scaleY(1.05); opacity: 1; }
            }
            @keyframes gsVoiceWaveIdle {
              0% { transform: scaleY(0.65); opacity: 0.45; }
              100% { transform: scaleY(1); opacity: 0.8; }
            }
          `}</style>

          <p className="text-sm sm:text-base font-semibold text-center text-white min-h-[24px] px-2">
            {transcript ? `"${transcript}"` : listening ? 'Speak now...' : 'Waiting for voice input'}
          </p>

          {errorMsg && (
            <p className="text-xs text-rose-300 text-center max-w-xs">{errorMsg}</p>
          )}
        </div>

        {/* Language Selector */}
        {supported && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {VOICE_LANG_OPTIONS.map((opt) => {
              const active = voiceLang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    if (voiceLang !== opt.code) {
                      switchingLangRef.current = true;
                      setVoiceLang(opt.code);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-[#1ed760] text-black border-[#1ed760]'
                      : 'bg-white/5 hover:bg-white/10 text-neutral-300 border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Editable Transcript / Search Fallback */}
        <form onSubmit={handleManualSubmit} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Recognized text appears here..."
            className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white/[0.08] border border-white/15 focus:border-[#1ed760] text-xs sm:text-sm text-white placeholder-neutral-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!transcript.trim()}
            className="px-3.5 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] disabled:opacity-40 text-black text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <Search size={14} />
            <span>Search</span>
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
