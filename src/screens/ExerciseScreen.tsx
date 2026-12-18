import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AudioEngine, SoundSettings } from '../audio/engine';
import { playBacking, supportsBacking } from '../audio/backing/backing';
import { useBacking } from '../audio/backing/useBacking';
import { MusicControls } from '../components/MusicControls';
import { Metronome } from '../audio/metronome';
import { useAudioInterruption } from '../audio/useAudioInterruption';
import { Notation } from '../components/Notation';
import type { TapDot } from '../components/Notation';
import { TimingBreakdown } from '../components/TimingBreakdown';
import { CountIn } from '../components/CountIn';
import { TapPad } from '../components/TapPad';
import type { Flash } from '../components/TapPad';
import { TrainingGuide } from '../components/TrainingGuide';
import type { Exercise } from '../content/exercise';
import { canVary } from '../core/generator';
import type { GeneratorOptions } from '../core/generator';
import { planSession, pulseAccuracy } from '../core/session';
import { beatTicks, flatten, measureTicks, noteOnsets, pulsesPerBar, secondsPerTick, totalTicks } from '../core/rhythm';
import { inputStart, matchWindowMs, rewindScore, scoreRhythm } from '../core/scoring';
import type { ScoreResult } from '../core/scoring';
import { EPSILON_MS } from '../core/timing';
import { fmtDuration, fmtMeasures } from '../lib/format';
import { recordResult } from '../lib/progress';
import { load, save } from '../lib/storage';
import { keepAwake, releaseAwake } from '../lib/wakeLock';

type Phase = 'ready' | 'play' | 'paused' | 'listen' | 'result';

const METRONOME_KEY = 'rt.metronomeDuringPlay';

/**
 * A stretch of continuous playback. Everything else uses "rhythm time":
 * seconds from the start of the rhythm, latency-corrected, so an attempt
 * can be paused and resumed (with a fresh count-in) without breaking scoring.
 */
interface Segment {
  /** Audio-clock time at which `startTick` sounds. */
  audioStart: number;
  startTick: number;
}

interface Props {
  engine: AudioEngine;
  exercise: Exercise;
  sounds: SoundSettings;
  onChangeSounds: (sounds: SoundSettings) => void;
  offsetMs: number;
  onBack: () => void;
  onOpenSettings: () => void;
  onNext?: () => void;
  generated?: GeneratorOptions;
  onGenerate?: (options: GeneratorOptions) => void;
}

export function ExerciseScreen({
  engine, exercise, sounds, onChangeSounds, offsetMs, onBack, onOpenSettings, onNext, generated, onGenerate,
}: Props) {
  const { rhythm, task } = exercise;
  const ear = task.mode === 'ear';
  const pulse = task.mode === 'pulse';
  const internalPulse = task.mode === 'pulse' && task.clicks.some((bar) => bar.includes('-'));
  const flat = useMemo(() => flatten(rhythm), [rhythm]);
  const beatsPerBar = pulsesPerBar(rhythm.time);
  const total = totalTicks(rhythm);
  const bars = rhythm.measures.length;
  const perMeasure = measureTicks(rhythm.time);

  const [demonstrating, setDemonstrating] = useState(false);
  const [replay, setReplay] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [bpm, setBpm] = useState(exercise.bpm);
  const canAccompany = supportsBacking(exercise);
  const music = useBacking(engine.ctx, canAccompany ? sounds.music : 'off', bpm);
  const stopMusic = useRef<(() => void) | null>(null);
  const [metronomeOn, setMetronomeOn] = useState(() => load(METRONOME_KEY, true));
  const [current, setCurrent] = useState<number | undefined>(undefined);
  const [countIn, setCountIn] = useState<number | null>(null);
  const [pausedTick, setPausedTick] = useState(0);
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [record, setRecord] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [dots, setDots] = useState<TapDot[]>([]);
  const [liveMissed, setLiveMissed] = useState<ReadonlySet<number>>(new Set());
  const [resultBpm, setResultBpm] = useState(bpm);

  const spt = secondsPerTick(rhythm, bpm);
  /** Expected notes in rhythm time (start = 0). */
  const onsets = useMemo(() => noteOnsets(rhythm, bpm, 0), [rhythm, bpm]);
  const windowS = useMemo(() => matchWindowMs(onsets.map((o) => o.time)) / 1000, [onsets]);

  const metronomeRef = useRef<Metronome | null>(null);
  const segRef = useRef<Segment | null>(null);
  // The result is the same snapshot used for live feedback, including rapid double taps.
  const attemptRef = useRef<ScoreResult | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => save(METRONOME_KEY, metronomeOn), [metronomeOn]);

  const setProgress = useCallback(
    (tick: number) => {
      if (progressRef.current) progressRef.current.style.width = `${Math.min(100, (tick / total) * 100)}%`;
    },
    [total],
  );

  const silence = useCallback(() => {
    stopMusic.current?.();
    stopMusic.current = null;
    metronomeRef.current?.stop();
    metronomeRef.current = null;
    segRef.current = null;
    setCurrent(undefined);
    setDemonstrating(false);
    setCountIn(null);
    void releaseAwake();
  }, []);

  useEffect(() => silence, [silence]);

  // Progress bar for phases where nothing is moving.
  useEffect(() => {
    if (phase === 'ready') setProgress(0);
    else if (phase === 'result') setProgress(total);
    else if (phase === 'paused') setProgress(pausedTick);
  }, [phase, pausedTick, total, setProgress]);

  // Playhead, count-in, progress and live "missed" detection, driven by what is audible now.
  useEffect(() => {
    if (phase !== 'play' && phase !== 'listen') return;
    const period = 60 / bpm;
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const seg = segRef.current;
      if (!seg) return;
      const now = engine.audibleNow();
      if (ear && phase === 'play') {
        const barSeconds = beatsPerBar * period;
        const demoEnd = seg.audioStart - barSeconds;
        if (now < demoEnd) {
          const demoStart = demoEnd - total * spt;
          const beat = Math.floor((now - (demoStart - barSeconds)) / period);
          setCountIn(now < demoStart ? Math.max(0, beat + 1) : null);
          setProgress(Math.max(0, (now - demoStart) / spt));
          return;
        }
        setDemonstrating(false);
      }
      if (now < seg.audioStart) {
        const beat = Math.floor((now - (seg.audioStart - beatsPerBar * period)) / period);
        setCountIn(Math.max(0, beat + 1));
        setCurrent(undefined);
        setProgress(seg.startTick);
        return;
      }
      setCountIn(null);
      const tick = (now - seg.audioStart) / spt + seg.startTick;
      setProgress(tick);
      if (bars >= 8 || generated) setRemaining(Math.max(0, Math.round((total - tick) * spt)));
      if (tick >= total) {
        setCurrent(undefined);
      } else {
        let i = flat.length - 1;
        while (i > 0 && flat[i].startTick > tick) i--;
        setCurrent(flat[i].index);
      }
      if (phase === 'play') {
        // A note is missed once its window has passed without a matching tap.
        const heard = now - offsetMs / 1000 - seg.audioStart + seg.startTick * spt;
        const missedNow: number[] = [];
        attemptRef.current?.notes.forEach((note) => {
          if (note.deviationMs === null && note.expected + windowS < heard) missedNow.push(note.index);
        });
        setLiveMissed((prev) =>
          prev.size === missedNow.length && missedNow.every((index) => prev.has(index)) ? prev : new Set(missedNow),
        );
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, engine, bpm, spt, flat, beatsPerBar, total, bars, windowS, offsetMs, setProgress, ear, generated]);

  const updateAttempt = (score: ScoreResult) => {
    attemptRef.current = score;
    setDots(
      score.taps.map((t) => ({
        tick: t.time / spt,
        grade: t.grade,
        noteTick: t.note === undefined ? undefined : flat[onsets[t.note].index].startTick,
      })),
    );
  };

  const finish = () => {
    const score = attemptRef.current;
    if (!score) return;
    silence();
    setResult(score);
    setResultBpm(bpm);
    setRecord(!generated && recordResult(exercise.id, score.score, score.stars, bpm));
    setPhase('result');
  };

  const runSegment = (kind: 'play' | 'listen', fromTick: number, playTaps = false) => {
    silence();
    setReplay(playTaps);
    setDemonstrating(ear && kind === 'play');
    const notes = playTaps && result
      ? result.taps.map((tap) => ({ time: tap.time * resultBpm / bpm }))
      : onsets;
    const { leadBeats, ...plan } = planSession(exercise, bpm, kind, fromTick, metronomeOn, notes);
    const metronome = new Metronome(engine, {
      bpm,
      ...plan,
      tailS: kind === 'play' ? Math.max(0, offsetMs / 1000) : 0,
      onEnd:
        kind === 'play'
          ? finish
          : () => {
              silence();
              setPhase(result ? 'result' : 'ready');
            },
    });
    metronomeRef.current = metronome;
    if (engine.ctx.state !== 'running') {
      void engine.unlock().catch(() => {
        if (metronomeRef.current === metronome) stop();
      });
    }
    const first = metronome.start(0.4);
    const audioStart = first + leadBeats * (60 / bpm);
    if (music.buffer) {
      stopMusic.current = playBacking(
        engine.ctx, engine.musicBus, music.buffer, bpm, audioStart,
        fromTick / beatTicks(rhythm.time), plan.maxBeats - leadBeats,
      );
    }
    segRef.current = { audioStart, startTick: fromTick };
    setCountIn(0);
    setProgress(fromTick);
    setRemaining((total - fromTick) * spt);
    setPhase(kind);
    void keepAwake();
  };

  const begin = (kind: 'play' | 'listen') => {
    if (kind === 'play') {
      setPausedTick(0);
      updateAttempt(scoreRhythm(onsets, [], 0));
      setLiveMissed(new Set());
      setResult(null);
    }
    setFlash(null);
    runSegment(kind, 0);
  };

  /** Pauses and rewinds to the start of the current measure, dropping what was played in it. */
  const pause = () => {
    const seg = segRef.current;
    let tick = seg ? seg.startTick : 0;
    if (seg) {
      const now = engine.audibleNow();
      if (now >= seg.audioStart) tick = (now - seg.audioStart) / spt + seg.startTick;
    }
    const from = Math.min(Math.floor(tick / perMeasure) * perMeasure, total - perMeasure);
    silence();
    if (attemptRef.current) {
      const kept = rewindScore(onsets, attemptRef.current, from * spt);
      updateAttempt(kept);
      const missed = kept.notes.filter((n) => n.expected < from * spt && n.deviationMs === null);
      setLiveMissed(new Set(missed.map((n) => n.index)));
    }
    setFlash(null);
    setPausedTick(from);
    setRemaining((total - from) * spt);
    setPhase('paused');
  };

  const stop = () => {
    silence();
    setPhase(result ? 'result' : 'ready');
  };

  const onTap = (timeStamp: number) => {
    if (demonstrating) return;
    engine.tapNow();
    const seg = segRef.current;
    const attempt = attemptRef.current;
    if (phase !== 'play' || !seg || !attempt) return;
    const start = seg.startTick * spt;
    const time = engine.perfToAudio(timeStamp) - offsetMs / 1000 - seg.audioStart + start;
    if (time < inputStart(onsets, start, windowS) - EPSILON_MS / 1000 || time >= total * spt) {
      setFlash({ grade: 'neutral', key: timeStamp });
      return;
    }
    const score = scoreRhythm(onsets, [...attempt.taps.map((tap) => tap.time), time], 0);
    updateAttempt(score);
    const last = score.taps.at(-1)!;
    setFlash({ grade: ear || internalPulse ? 'neutral' : last.grade === 'extra' ? 'miss' : last.grade, key: timeStamp });
  };

  const resultMissed = useMemo(
    () => new Set(result?.notes.filter((n) => n.deviationMs === null).map((n) => n.index) ?? []),
    [result],
  );

  const showLive = phase === 'play' || phase === 'paused';
  const shownTaps = showLive || phase === 'result' ? dots : undefined;
  const shownMissed = showLive ? liveMissed : phase === 'result' ? resultMissed : undefined;

  const counts = result
    ? {
        perfect: result.notes.filter((n) => n.grade === 'perfect').length,
        good: result.notes.filter((n) => n.grade === 'good').length,
        miss: result.notes.filter((n) => n.grade === 'miss').length,
      }
    : null;

  const accuracy = internalPulse && result ? pulseAccuracy(task, beatTicks(rhythm.time), flat, result.notes) : null;
  const running = phase === 'play' || phase === 'listen';
  useAudioInterruption(engine.ctx, running, () => {
    if (!segRef.current) return;
    if (phase === 'play' && !ear) pause();
    else stop();
  });
  const locked = running || phase === 'paused';
  const reveal = phase === 'result' || (phase === 'listen' && !!result);
  const showSheet = task.mode === 'reading' || reveal;
  const canPause = phase === 'play' && !ear;
  let status = exercise.hint;
  if (phase === 'ready' && ear && !sounds.tapVolume) status = 'Чтобы услышать образец, увеличь громкость тапа в настройках.';
  else if (phase === 'ready' && pulse && !sounds.metronomeVolume) status = 'Увеличь громкость метронома в настройках.';
  else if (running && countIn === 0) status = 'Приготовься…';
  else if (demonstrating) status = countIn !== null ? 'Сначала послушай' : 'Запоминай ритм';
  else if (running && countIn !== null) status = phase === 'play' ? 'Вступай после отсчёта' : 'Сейчас прозвучит ритм';
  else if (phase === 'play') status = ear ? 'Повтори!' : pulse ? exercise.hint : 'Играй!';
  else if (phase === 'listen') status = replay ? 'Твои удары' : 'Слушай ритм';
  else if (phase === 'paused') status = `Пауза. Продолжишь с такта ${pausedTick / perMeasure + 1}`;

  const padLabel = demonstrating || phase === 'listen' ? 'Слушай' : phase === 'play' ? '' : 'Тапай здесь';
  const restarting = phase === 'paused' || (phase === 'play' && countIn !== null);

  const reviewMeasure = ear ? 0 : bars - 1;
  const focusMeasure = restarting ? pausedTick / perMeasure : phase === 'result' ? reviewMeasure : undefined;
  const bar = current === undefined ? focusMeasure ?? (countIn === null ? bars - 1 : 0) : flat[current].measure;
  const position = (running && !internalPulse) || phase === 'paused'
    ? `Такт ${bar + 1} из ${bars} · осталось ${fmtDuration(remaining)}`
    : `${fmtMeasures(bars)} · ${fmtDuration(total * spt)}`;

  return (
    <main className={`app exercise is-${phase}`}>
      <header className="top">
        <button className="back" onClick={onBack} aria-label="Назад">
          ←
        </button>
        <div className="exercise-title">
          <h1>{exercise.title}</h1>
          {(generated || bars >= 8 || ear || beatsPerBar !== rhythm.time.beats) && (
            <small className="exercise-meta">
              {ear ? fmtMeasures(bars) : position}
              {beatsPerBar !== rhythm.time.beats && ' · ♩. = 1 доля'}
            </small>
          )}
        </div>
        <button className="icon" onClick={onOpenSettings} disabled={locked} aria-label="Настройки">
          ⚙︎
        </button>
      </header>

      <section className="card notation-card">
        <div className="notation-meta">
          <span className="meter">{rhythm.time.beats}/{rhythm.time.unit}</span>
          <div className="tempo">
            <button onClick={() => setBpm((b) => Math.max(40, b - 5))} disabled={locked} aria-label="Медленнее">
              −
            </button>
            <span>
              <strong>{bpm}</strong> BPM
            </span>
            <button onClick={() => setBpm((b) => Math.min(200, b + 5))} disabled={locked} aria-label="Быстрее">
              +
            </button>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={pulse || metronomeOn}
              disabled={running || pulse}
              onChange={(e) => setMetronomeOn(e.target.checked)}
            />
            <span className="track" aria-hidden />
            метроном
          </label>
        </div>
        {canAccompany && (
          <MusicControls sounds={sounds} onChange={onChangeSounds} locked={locked} />
        )}
        <div className="progress-track">
          <div className="progress-fill" ref={progressRef} hidden={internalPulse && phase === 'play'} />
        </div>
        {showSheet ? (
          <Notation
            rhythm={rhythm}
            current={current}
            focusMeasure={focusMeasure}
            taps={replay && phase === 'listen' ? dots : shownTaps}
            missed={replay && phase === 'listen' ? resultMissed : shownMissed}
          />
        ) : (
          <TrainingGuide
            exercise={exercise}
            bar={internalPulse || phase === 'ready' ? 0 : bar}
            playing={running}
            demonstrating={demonstrating}
            counting={countIn !== null}
          />
        )}
        {phase === 'result' && (pulse || ear) && (
          <p className="review-help muted">Ноты — образец. Точки — твои удары, пустые кружки — пропуски.</p>
        )}
      </section>

      {phase === 'result' && result && counts ? (
        <section className="card result compact">
          <div className="result-head">
            <span className="stars" aria-label={`${result.stars} из 3`}>
              {[1, 2, 3].map((s) => (
                <span key={s} className={s <= result.stars ? 'on' : ''}>
                  ★
                </span>
              ))}
            </span>
            <span className="score">
              {result.score}%{record && <span className="record"> рекорд!</span>}
            </span>
          </div>
          {bpm !== resultBpm && <p className="muted">Попытка при {resultBpm} BPM</p>}
          <div className="stats">
            <div>
              <span className="perfect">{counts.perfect}</span>точно
            </div>
            <div>
              <span className="good">{counts.good}</span>хорошо
            </div>
            <div>
              <span className="miss">{counts.miss}</span>мимо
            </div>
            <div>
              <span>{result.extraTaps}</span>лишних
            </div>
          </div>
          {Math.abs(result.meanMs) >= 15 && counts.miss < result.notes.length && (
            <p className="muted tendency">
              В среднем на {Math.abs(result.meanMs).toFixed(0)} мс {result.meanMs < 0 ? 'раньше' : 'позже'}
            </p>
          )}
          {accuracy && (
            <p className="muted tendency">
              Со щелчком {accuracy.withClick.hits}/{accuracy.withClick.total} · В тишине {accuracy.silent.hits}/{accuracy.silent.total}
            </p>
          )}
          {bars >= 32 && <TimingBreakdown rhythm={rhythm} result={result} />}
        </section>
      ) : (
        <p className={`status small ${running ? 'cue' : ''}`} role="status">{status}</p>
      )}

      {music.loading && <p className="music-state muted" role="status">Готовим музыку…</p>}
      {music.failed && !locked && (
        <p className="music-state muted" role="status">
          Можно играть без музыки. <button className="link" onClick={music.retry}>Загрузить ещё раз</button>
        </p>
      )}
      <div className={ear && phase === 'result' ? 'buttons ear-review' : 'buttons'}>
        {running ? (
          <button className={canPause ? '' : 'danger'} onClick={canPause ? pause : stop}>
            {canPause ? 'Пауза' : 'Стоп'}
          </button>
        ) : phase === 'paused' ? (
          <>
            <button onClick={() => begin('play')}>Заново</button>
            <button className="primary" onClick={() => runSegment('play', pausedTick)}>
              Продолжить
            </button>
          </>
        ) : (
          <>
            {(!ear || result) && (
              <button disabled={music.loading} onClick={() => begin('listen')}>
                {ear ? 'Образец' : 'Послушать'}
              </button>
            )}
            {ear && result && (
              <button disabled={!result.taps.length} onClick={() => runSegment('listen', 0, true)}>Мои удары</button>
            )}
            <button className="primary" disabled={music.loading} onClick={() => begin('play')}>
              {phase === 'result' ? 'Ещё раз' : ear ? 'Слушать и повторить' : 'Играть'}
            </button>
            {generated && onGenerate && canVary(generated) && (
              <button onClick={() => onGenerate({ ...generated, bpm })}>Другой</button>
            )}
            {phase === 'result' && onNext && result && result.stars > 0 && <button onClick={onNext}>Дальше →</button>}
          </>
        )}
      </div>

      {phase !== 'result' && (
        <TapPad
          enabled={phase !== 'listen' && !demonstrating}
          label={countIn !== null ? <CountIn beats={beatsPerBar} current={countIn} /> : padLabel}
          flash={flash}
          onTap={onTap}
        />
      )}
    </main>
  );
}
