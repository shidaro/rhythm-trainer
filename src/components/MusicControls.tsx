import { STYLES } from '../audio/backing/backing';
import type { SoundSettings } from '../audio/engine';

interface Props {
  sounds: SoundSettings;
  onChange: (sounds: SoundSettings) => void;
  locked?: boolean;
}

export function MusicControls({ sounds, onChange, locked }: Props) {
  return (
    <div className="music-controls">
      <label>
        Музыка
        <select
          value={sounds.music}
          disabled={locked}
          onChange={(e) => onChange({ ...sounds, music: e.target.value as SoundSettings['music'] })}
        >
          {Object.entries(STYLES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <input
        aria-label="Громкость музыки"
        type="range"
        min={0}
        max={1}
        step={0.05}
        disabled={sounds.music === 'off'}
        value={sounds.musicVolume}
        onChange={(e) => onChange({ ...sounds, musicVolume: Number(e.target.value) })}
      />
    </div>
  );
}
