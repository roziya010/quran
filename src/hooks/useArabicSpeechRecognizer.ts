import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((ev: Event) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export type SpeechEngineState =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'reconnecting'
  | 'paused'
  | 'error';

export type MicDiagnosticStatus =
  | 'unknown'
  | 'ready'
  | 'denied'
  | 'no_microphone'
  | 'unsupported_browser';

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useArabicSpeechRecognizer(speechLang: 'ar-SA' | 'ar-EG' | 'ar' = 'ar-SA') {
  const [isSupported] = useState<boolean>(() => !!getSpeechRecognitionCtor());
  const [engineState, setEngineState] = useState<SpeechEngineState>('idle');
  const [micStatus, setMicStatus] = useState<MicDiagnosticStatus>(() =>
    getSpeechRecognitionCtor() ? 'unknown' : 'unsupported_browser'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [finalTranscript, setFinalTranscript] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [interimSettled, setInterimSettled] = useState<boolean>(false);
  const [alternativeTranscripts, setAlternativeTranscripts] = useState<string[]>([]);
  const [restartCount, setRestartCount] = useState<number>(0);
  const [audioActiveLevel, setAudioActiveLevel] = useState<number>(0);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const shouldListenRef = useRef<boolean>(false);
  const committedTextRef = useRef<string>('');
  const committedAltsRef = useRef<string[]>(['', '']);
  const currentSessionFinalRef = useRef<string>('');
  const currentSessionAltsRef = useRef<string[]>(['', '']);
  const restartTimerRef = useRef<number | null>(null);
  const interimSettleTimerRef = useRef<number | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setAudioActiveLevel(0);
  }, []);

  const verifyMicrophonePermission = useCallback(async (): Promise<boolean> => {
    if (!getSpeechRecognitionCtor()) {
      setMicStatus('unsupported_browser');
      setErrorMessage(
        'This browser does not support SpeechRecognition. On Android, open this app in Google Chrome.'
      );
      return false;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return true;
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const hasInput = devices.some((d) => d.kind === 'audioinput');
      if (devices.length > 0 && !hasInput) {
        setMicStatus('no_microphone');
        setErrorMessage('No microphone was detected on this device.');
        return false;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus('ready');
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        setMicStatus('denied');
        setErrorMessage(
          'Microphone permission denied. Allow microphone access in browser settings and try again.'
        );
        return false;
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setMicStatus('no_microphone');
        setErrorMessage('No working microphone was found on this device.');
        return false;
      }
      setErrorMessage(`Microphone error: ${err instanceof Error ? err.message : 'Unknown error'}`);
      return false;
    }
  }, []);

  const runQuickMicTest = useCallback(async () => {
    stopAudioMeter();
    const ok = await verifyMicrophonePermission();
    if (!ok || !navigator.mediaDevices?.getUserMedia) return false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / Math.max(1, data.length);
          setAudioActiveLevel(Math.min(100, Math.round((avg / 90) * 100)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
        window.setTimeout(() => stopAudioMeter(), 4000);
      }
      return true;
    } catch {
      stopAudioMeter();
      return false;
    }
  }, [stopAudioMeter, verifyMicrophonePermission]);

  const spawnRecognitionInstance = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicStatus('unsupported_browser');
      setEngineState('error');
      setErrorMessage(
        'Web Speech API is not supported in this browser. Please use Google Chrome on Android or Desktop.'
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore cleanup error
      }
    }

    currentSessionFinalRef.current = '';
    currentSessionAltsRef.current = ['', ''];

    const rec = new Ctor();
    rec.lang = speechLang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      setEngineState('listening');
      setMicStatus('ready');
      setErrorMessage(null);
    };

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      let sessionFinal = '';
      let sessionAlt1 = '';
      let sessionAlt2 = '';
      let sessionInterim = '';

      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const primary = result[0]?.transcript || '';
        const alt1 = result[1]?.transcript || primary;
        const alt2 = result[2]?.transcript || alt1;

        if (result.isFinal) {
          sessionFinal += `${primary} `;
          sessionAlt1 += `${alt1} `;
          sessionAlt2 += `${alt2} `;
        } else {
          sessionInterim += `${primary} `;
        }
      }

      currentSessionFinalRef.current = sessionFinal.trim();
      currentSessionAltsRef.current = [sessionAlt1.trim(), sessionAlt2.trim()];

      const combinedFinal = [committedTextRef.current, currentSessionFinalRef.current]
        .filter(Boolean)
        .join(' ')
        .trim();

      const combinedAlt1 = [committedAltsRef.current[0], currentSessionAltsRef.current[0]]
        .filter(Boolean)
        .join(' ')
        .trim();
      const combinedAlt2 = [committedAltsRef.current[1], currentSessionAltsRef.current[1]]
        .filter(Boolean)
        .join(' ')
        .trim();

      const nextInterim = sessionInterim.trim();
      setFinalTranscript(combinedFinal);
      setAlternativeTranscripts([combinedAlt1, combinedAlt2].filter(Boolean));
      setInterimTranscript(nextInterim);
      setInterimSettled(false);

      if (interimSettleTimerRef.current) {
        clearTimeout(interimSettleTimerRef.current);
      }
      if (nextInterim) {
        interimSettleTimerRef.current = window.setTimeout(() => {
          setInterimSettled(true);
        }, 850);
      }
    };

    rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') {
        return;
      }
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        shouldListenRef.current = false;
        setMicStatus('denied');
        setEngineState('error');
        setErrorMessage(
          'Microphone permission was denied. Tap the lock/site icon in the address bar and allow Microphone access.'
        );
        return;
      }
      if (ev.error === 'audio-capture') {
        shouldListenRef.current = false;
        setMicStatus('no_microphone');
        setEngineState('error');
        setErrorMessage(
          'Could not capture microphone audio. Close any other app using the mic and try again.'
        );
        return;
      }
      if (ev.error === 'network') {
        setErrorMessage(
          navigator.onLine
            ? 'Speech recognition network hiccup. Automatically reconnecting...'
            : 'No internet connection. Android Chrome speech-to-text requires internet unless an offline Arabic speech pack is installed.'
        );
        return;
      }
      setErrorMessage(`Speech engine notice: ${ev.error}`);
    };

    rec.onend = () => {
      if (interimSettleTimerRef.current) {
        clearTimeout(interimSettleTimerRef.current);
        interimSettleTimerRef.current = null;
      }
      if (currentSessionFinalRef.current) {
        committedTextRef.current = [committedTextRef.current, currentSessionFinalRef.current]
          .filter(Boolean)
          .join(' ')
          .trim();
        committedAltsRef.current = [
          [committedAltsRef.current[0], currentSessionAltsRef.current[0]]
            .filter(Boolean)
            .join(' ')
            .trim(),
          [committedAltsRef.current[1], currentSessionAltsRef.current[1]]
            .filter(Boolean)
            .join(' ')
            .trim(),
        ];
        currentSessionFinalRef.current = '';
        currentSessionAltsRef.current = ['', ''];
        setFinalTranscript(committedTextRef.current);
      }
      setInterimTranscript('');
      setInterimSettled(false);

      if (shouldListenRef.current) {
        setEngineState('reconnecting');
        setRestartCount((c) => c + 1);
        restartTimerRef.current = window.setTimeout(() => {
          if (shouldListenRef.current) {
            spawnRecognitionInstance();
          }
        }, 160);
      } else {
        setEngineState((prev) => (prev === 'error' ? 'error' : 'idle'));
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch (err) {
      setErrorMessage(
        `Failed to start microphone speech recognizer: ${
          err instanceof Error ? err.message : 'Unknown error'
        }`
      );
      setEngineState('error');
      shouldListenRef.current = false;
    }
  }, [speechLang]);

  /**
   * Calls SpeechRecognition.start() synchronously within the user tap event
   * so Android Chrome and iOS/Desktop browsers preserve the user-gesture mic permission chain.
   */
  const startListening = useCallback(
    (preserveTranscript = false): boolean => {
      stopAudioMeter();
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }

      if (!preserveTranscript) {
        committedTextRef.current = '';
        committedAltsRef.current = ['', ''];
        currentSessionFinalRef.current = '';
        currentSessionAltsRef.current = ['', ''];
        setFinalTranscript('');
        setInterimTranscript('');
        setInterimSettled(false);
        setAlternativeTranscripts([]);
        setRestartCount(0);
      }

      setErrorMessage(null);
      setEngineState('requesting_permission');
      shouldListenRef.current = true;
      spawnRecognitionInstance();
      return true;
    },
    [spawnRecognitionInstance, stopAudioMeter]
  );

  const pauseListening = useCallback(() => {
    shouldListenRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setInterimTranscript('');
    setInterimSettled(false);
    setEngineState('paused');
  }, []);

  const stopListening = useCallback(() => {
    shouldListenRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setInterimTranscript('');
    setInterimSettled(false);
    setEngineState('idle');
  }, []);

  const resetTranscript = useCallback(() => {
    committedTextRef.current = '';
    committedAltsRef.current = ['', ''];
    currentSessionFinalRef.current = '';
    currentSessionAltsRef.current = ['', ''];
    setFinalTranscript('');
    setInterimTranscript('');
    setInterimSettled(false);
    setAlternativeTranscripts([]);
    setRestartCount(0);
    setErrorMessage(null);
  }, []);

  const seedTranscript = useCallback((text: string) => {
    committedTextRef.current = text.trim();
    committedAltsRef.current = [text.trim(), text.trim()];
    currentSessionFinalRef.current = '';
    setFinalTranscript(text.trim());
    setInterimTranscript('');
    setInterimSettled(false);
  }, []);

  useEffect(() => {
    return () => {
      shouldListenRef.current = false;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      if (interimSettleTimerRef.current) clearTimeout(interimSettleTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      stopAudioMeter();
    };
  }, [stopAudioMeter]);

  return {
    isSupported,
    engineState,
    micStatus,
    errorMessage,
    finalTranscript,
    interimTranscript,
    interimSettled,
    alternativeTranscripts,
    restartCount,
    audioActiveLevel,
    startListening,
    pauseListening,
    stopListening,
    resetTranscript,
    seedTranscript,
    verifyMicrophonePermission,
    runQuickMicTest,
  };
}
