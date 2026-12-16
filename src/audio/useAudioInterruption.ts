import { useEffect, useEffectEvent } from 'react';

/** Pause as soon as the browser stops delivering audio or hides the exercise. */
export function useAudioInterruption(ctx: AudioContext, active: boolean, interrupt: () => void) {
  const onInterrupt = useEffectEvent(interrupt);
  useEffect(() => {
    if (!active) return;
    const check = () => {
      if (document.hidden || ctx.state !== 'running') onInterrupt();
    };
    document.addEventListener('visibilitychange', check);
    ctx.addEventListener('statechange', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      ctx.removeEventListener('statechange', check);
    };
  }, [ctx, active]);
}
