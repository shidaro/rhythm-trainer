import { useCallback, useEffect, useState } from 'react';
import { AudioEngine } from './audio/engine';
import type { SoundSettings } from './audio/engine';
import { COURSES } from './content/catalog';
import type { Mode } from './content/catalog';
import { loadSounds, saveSounds } from './lib/settings';
import { load, remove, save } from './lib/storage';
import { ExerciseScreen } from './screens/ExerciseScreen';
import { Home } from './screens/Home';
import { Settings } from './screens/Settings';
import { TimingLab } from './screens/TimingLab';

type Route =
  | { name: 'home' }
  | { name: 'lab' }
  | { name: 'settings'; back: Route }
  | { name: 'exercise'; id: string };

const OFFSET_KEY = 'rt.offsetMs';

function savedSection(mode: Mode) {
  const index = load<number>(`rt.${mode}Section`, 0);
  return Number.isInteger(index) && COURSES[mode].sections[index] ? index : 0;
}

export default function App() {
  const [engine, setEngine] = useState<AudioEngine | null>(null);
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const [offsetMs, setOffsetMs] = useState<number | null>(() => load<number | null>(OFFSET_KEY, null));

  const [mode, setMode] = useState<Mode>(() => {
    const saved = load<Mode>('rt.mode', 'reading');
    return Object.hasOwn(COURSES, saved) ? saved : 'reading';
  });
  const [section, setSection] = useState(() => savedSection(mode));
  const [sounds, setSounds] = useState<SoundSettings>(loadSounds);

  useEffect(() => {
    engine?.setSounds(sounds);
    saveSounds(sounds);
  }, [engine, sounds]);

  const changeOffset = useCallback((ms: number | null) => {
    setOffsetMs(ms);
    if (ms === null) remove(OFFSET_KEY);
    else save(OFFSET_KEY, ms);
  }, []);

  const unlock = async () => {
    const next = engine ?? new AudioEngine();
    next.setSounds(sounds);
    await next.unlock();
    setEngine(next);
    try {
      await navigator.storage?.persist?.();
    } catch {
      /* ignore */
    }
  };

  if (!engine) {
    return (
      <main className="app start">
        <h1>Тренажёр ритма</h1>
        <p className="muted">Пульс, слух и чтение с листа</p>
        <button className="primary big" onClick={unlock}>
          Начать
        </button>
        <p className="hint">Включи звук. Лучше всего работает в наушниках или через динамик телефона.</p>
      </main>
    );
  }

  const home = () => setRoute({ name: 'home' });
  const openSettings = () => setRoute({ name: 'settings', back: route });

  if (route.name === 'settings') {
    return (
      <Settings
        engine={engine}
        sounds={sounds}
        onChange={setSounds}
        onBack={() => setRoute(route.back)}
        onOpenLab={() => setRoute({ name: 'lab' })}
      />
    );
  }

  if (route.name === 'lab') {
    return <TimingLab engine={engine} offsetMs={offsetMs} onOffsetChange={changeOffset} onBack={home} />;
  }

  if (route.name === 'exercise') {
    const { exercises } = COURSES[mode].sections[section];
    const exercise = exercises.find((ex) => ex.id === route.id);
    if (exercise) {
      const next = exercises[exercises.indexOf(exercise) + 1];
      return (
        <ExerciseScreen
          key={exercise.id}
          engine={engine}
          exercise={exercise}
          sounds={sounds}
          onChangeSounds={setSounds}
          offsetMs={offsetMs ?? 0}
          onBack={home}
          onOpenSettings={openSettings}
          onNext={next ? () => setRoute({ name: 'exercise', id: next.id }) : undefined}
        />
      );
    }
  }

  return (
    <Home
      mode={mode}
      onModeChange={(next) => {
        setMode(next);
        setSection(savedSection(next));
        save('rt.mode', next);
      }}
      section={section}
      onSectionChange={(index) => {
        setSection(index);
        save(`rt.${mode}Section`, index);
      }}
      offsetMs={offsetMs}
      onOpenExercise={(id) => setRoute({ name: 'exercise', id })}
      onOpenLab={() => setRoute({ name: 'lab' })}
      onOpenSettings={openSettings}
    />
  );
}
