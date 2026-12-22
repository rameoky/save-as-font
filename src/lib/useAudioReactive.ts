import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage, type Lang } from '../i18n/LanguageContext';

export type AudioSourceMode = 'manual' | 'demo';

export interface AudioReactiveState {
  mode: AudioSourceMode;
  isLoading: boolean;
  level: number; // 0..1 beat-locked transient energy
  bass: number; // 0..1 low-frequency energy
  mid: number; // 0..1 mid-frequency energy
  treble: number; // 0..1 high-frequency energy
  bins: number[]; // 16 normalized smoothed frequency bands (0..1)
  error: string | null;
  startDemo: () => Promise<void>;
  stop: () => void;
}

const DEFAULT_TRACK_URL = '/audio/omfg-hello.mp3';
const BIN_COUNT = 16;
const ZERO_BINS = Array.from({ length: BIN_COUNT }, () => 0);

// Logarithmic bin ranges spanning audible music bins 0..448 (at fftSize=2048, ~21.5 Hz/bin)
const LOG_BAND_EDGES: readonly number[] = [
  0, 2, 4, 7, 11, 16, 23, 33, 46, 64, 88, 120, 164, 220, 292, 370, 448,
];

// Initial per-band adaptive bounds for Phase's [highs >4kHz, mids 400-6kHz, bass <500Hz]
const INITIAL_BAND_MIN: [number, number, number] = [40, 70, 90];
const INITIAL_BAND_MAX: [number, number, number] = [80, 130, 160];

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

/**
 * Shared Web Audio reactive hook for sound-sensitive typefaces
 * (Goertek, Phase, SONICTYPE, phono). Plays "OMFG — Hello" (Alex Savage,
 * distributed with CC BY attribution) via AudioBufferSourceNode -> AnalyserNode
 * with zero browser permission prompts and beat-locked transient detection.
 */
export function useAudioReactive(
  trackUrl: string = DEFAULT_TRACK_URL,
  langOverride?: Lang,
): AudioReactiveState {
  const { lang: ctxLang } = useLanguage();
  const lang = langOverride ?? ctxLang;
  const [mode, setMode] = useState<AudioSourceMode>('manual');
  const [isLoading, setIsLoading] = useState(false);
  const [level, setLevel] = useState(0);
  const [bass, setBass] = useState(0);
  const [mid, setMid] = useState(0);
  const [treble, setTreble] = useState(0);
  const [bins, setBins] = useState<number[]>(ZERO_BINS);
  const [error, setError] = useState<string | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const bufferUrlRef = useRef<string>(trackUrl);
  const demoGainRef = useRef<GainNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const sessionRef = useRef(0);

  const smoothBinsRef = useRef<number[]>(Array.from({ length: BIN_COUNT }, () => 0));
  const smoothLevelRef = useRef(0);
  const floorRef = useRef(0.18);
  const bandMinRef = useRef<[number, number, number]>([...INITIAL_BAND_MIN]);
  const bandMaxRef = useRef<[number, number, number]>([...INITIAL_BAND_MAX]);
  const bandSmoothRef = useRef<[number, number, number]>([0, 0, 0]);
  const modeRef = useRef<AudioSourceMode>('manual');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    if (bufferUrlRef.current !== trackUrl) {
      bufferUrlRef.current = trackUrl;
      bufferRef.current = null;
    }
  }, [trackUrl]);

  const stopInternal = useCallback(() => {
    sessionRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
      } catch {
        // ignore already-stopped errors
      }
      try {
        sourceRef.current.disconnect();
      } catch {
        // ignore disconnect errors
      }
      sourceRef.current = null;
    }
    if (demoGainRef.current) {
      try {
        demoGainRef.current.disconnect();
      } catch {
        // ignore disconnect errors
      }
      demoGainRef.current = null;
    }
    setIsLoading(false);
    smoothBinsRef.current = Array.from({ length: BIN_COUNT }, () => 0);
    smoothLevelRef.current = 0;
    floorRef.current = 0.18;
    bandMinRef.current = [...INITIAL_BAND_MIN];
    bandMaxRef.current = [...INITIAL_BAND_MAX];
    bandSmoothRef.current = [0, 0, 0];
    setLevel(0);
    setBass(0);
    setMid(0);
    setTreble(0);
    setBins(ZERO_BINS);
  }, []);

  const stop = useCallback(() => {
    modeRef.current = 'manual';
    stopInternal();
    setMode('manual');
    setError(null);
  }, [stopInternal]);

  const ensureAudioContext = useCallback(async (): Promise<{
    ctx: AudioContext;
    analyser: AnalyserNode;
  }> => {
    let ctx = ctxRef.current;
    if (!ctx || ctx.state === 'closed') {
      const Ctor = getAudioContextCtor();
      if (!Ctor) {
        throw new Error(
          lang === 'ru'
            ? 'Браузер не поддерживает Web Audio API'
            : 'Your browser does not support the Web Audio API',
        );
      }
      ctx = new Ctor();
      ctxRef.current = ctx;
      bufferRef.current = null;
    }
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    let analyser = analyserRef.current;
    if (!analyser || analyser.context !== ctx) {
      analyser = ctx.createAnalyser();
      // Matches Phase's original Web Audio setup (main-0.0.1.js): 1024 bins (~21.5 Hz/bin at 44.1 kHz)
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.2;
      analyserRef.current = analyser;
    }
    return { ctx, analyser };
  }, [lang]);

  const startLoop = useCallback((analyser: AnalyserNode) => {
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const timeData = new Float32Array(analyser.fftSize);

    const tick = () => {
      if (modeRef.current === 'manual') return;

      analyser.getByteFrequencyData(freqData);
      analyser.getFloatTimeDomainData(timeData);

      // Instantaneous RMS amplitude
      let sqSum = 0;
      for (let i = 0; i < timeData.length; i += 1) {
        sqSum += timeData[i] * timeData[i];
      }
      const rms = Math.sqrt(sqSum / timeData.length);

      // Sub-bass/kick energy (~0..300 Hz, bins 0..14 at fftSize=2048)
      let kickSum = 0;
      const kickEnd = Math.min(15, freqData.length);
      for (let i = 0; i < kickEnd; i += 1) {
        kickSum += freqData[i] / 255;
      }
      const kickEnergy = kickSum / Math.max(1, kickEnd);

      // Snare/mid punch (~300..1500 Hz, bins 15..70 at fftSize=2048)
      let midSum = 0;
      const midStart = Math.min(15, freqData.length);
      const midEnd = Math.min(71, freqData.length);
      for (let i = midStart; i < midEnd; i += 1) {
        midSum += freqData[i] / 255;
      }
      const midPunch = midSum / Math.max(1, midEnd - midStart);

      // Exact Phase (main-0.0.1.js) Hz-domain 3-band RMS split:
      // highs > 4000 Hz, mids 400..6000 Hz, bass < 500 Hz
      const hzPerBin = analyser.context.sampleRate / analyser.fftSize;
      let highsSq = 0;
      let highsN = 0;
      let midsSq = 0;
      let midsN = 0;
      let bassSq = 0;
      let bassN = 0;

      for (let i = 0; i < freqData.length; i += 1) {
        const hz = i * hzPerBin;
        const val = freqData[i];
        const sq = val * val;
        if (hz < 500) {
          bassSq += sq;
          bassN += 1;
        }
        if (hz > 400 && hz < 6000) {
          midsSq += sq;
          midsN += 1;
        }
        if (hz > 4000) {
          highsSq += sq;
          highsN += 1;
        }
      }

      const rawBands: [number, number, number] = [
        highsN > 0 ? Math.sqrt(highsSq / highsN) : 0,
        midsN > 0 ? Math.sqrt(midsSq / midsN) : 0,
        bassN > 0 ? Math.sqrt(bassSq / bassN) : 0,
      ];

      // Independent per-band adaptive floor/ceiling so PH1/PH2/PH3 never collapse into global volume
      const bMin = bandMinRef.current;
      const bMax = bandMaxRef.current;
      const bSmooth = bandSmoothRef.current;

      for (let k = 0; k < 3; k += 1) {
        const v = rawBands[k];
        if (v < bMin[k]) {
          bMin[k] += (v - bMin[k]) * 0.15;
        } else {
          bMin[k] += (v - bMin[k]) * 0.008;
        }
        if (v > bMax[k]) {
          bMax[k] += (v - bMax[k]) * 0.22;
        } else {
          bMax[k] += (v - bMax[k]) * 0.004;
        }
        const span = Math.max(18, bMax[k] - bMin[k]);
        const norm = Math.max(0, Math.min(1, (v - bMin[k]) / span));
        const alpha = norm > bSmooth[k] ? 0.72 : 0.32;
        bSmooth[k] += (norm - bSmooth[k]) * alpha;
      }

      // Logarithmically spaced 16-band equalizer
      const nextBins = smoothBinsRef.current;
      for (let b = 0; b < BIN_COUNT; b += 1) {
        const start = LOG_BAND_EDGES[b];
        const end = Math.min(freqData.length, Math.max(start + 1, LOG_BAND_EDGES[b + 1]));
        let acc = 0;
        for (let k = start; k < end; k += 1) {
          acc += freqData[k] / 255;
        }
        const gain = b < 4 ? 1.05 : b < 10 ? 1.2 : 1.45;
        const rawVal = Math.min(1, (acc / Math.max(1, end - start)) * gain);
        const alpha = rawVal > nextBins[b] ? 0.62 : 0.22;
        nextBins[b] += (rawVal - nextBins[b]) * alpha;
      }

      // Adaptive floor tracking tuned for Goertek's beat-locked global transient level
      const energy = kickEnergy * 0.72 + midPunch * 0.28 + rms * 0.85;
      const floorRate = energy > floorRef.current ? 0.06 : 0.03;
      floorRef.current += (energy - floorRef.current) * floorRate;

      const pulse = Math.max(0, Math.min(1, (energy - floorRef.current * 0.72) * 2.4));
      const lvlAlpha = pulse > smoothLevelRef.current ? 0.65 : 0.22;
      smoothLevelRef.current += (pulse - smoothLevelRef.current) * lvlAlpha;

      setLevel(smoothLevelRef.current);
      setTreble(bSmooth[0]);
      setMid(bSmooth[1]);
      setBass(bSmooth[2]);
      setBins([...nextBins]);

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startDemo = useCallback(async () => {
    stopInternal();
    const session = sessionRef.current;
    setError(null);
    setIsLoading(true);

    try {
      const { ctx, analyser } = await ensureAudioContext();
      if (session !== sessionRef.current) return;

      if (!bufferRef.current || bufferUrlRef.current !== trackUrl) {
        const res = await fetch(trackUrl);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const arr = await res.arrayBuffer();
        if (session !== sessionRef.current) return;

        const decoded = await ctx.decodeAudioData(arr);
        if (session !== sessionRef.current) return;

        bufferRef.current = decoded;
        bufferUrlRef.current = trackUrl;
      }

      if (session !== sessionRef.current || !bufferRef.current) return;

      const source = ctx.createBufferSource();
      source.buffer = bufferRef.current;
      source.loop = true;

      const master = ctx.createGain();
      master.gain.value = 0.65;

      source.connect(master);
      master.connect(analyser);
      analyser.connect(ctx.destination);

      sourceRef.current = source;
      demoGainRef.current = master;

      setIsLoading(false);
      modeRef.current = 'demo';
      setMode('demo');
      source.start(0);
      startLoop(analyser);
    } catch {
      if (session !== sessionRef.current) return;
      stopInternal();
      modeRef.current = 'manual';
      setMode('manual');
      setError(
        lang === 'ru'
          ? 'Не удалось загрузить встроенный трек'
          : 'Failed to load built-in track',
      );
    }
  }, [ensureAudioContext, lang, startLoop, stopInternal, trackUrl]);

  useEffect(() => {
    return () => {
      modeRef.current = 'manual';
      stopInternal();
      if (ctxRef.current) {
        try {
          void ctxRef.current.close();
        } catch {
          // ignore
        }
        ctxRef.current = null;
      }
    };
  }, [stopInternal]);

  return {
    mode,
    isLoading,
    level,
    bass,
    mid,
    treble,
    bins,
    error,
    startDemo,
    stop,
  };
}
