async function installOffline(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return false;
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    if (registration.active?.state === 'activated') return true;
    const worker = registration.installing ?? registration.waiting ?? registration.active;
    if (!worker) return false;
    return await new Promise<boolean>((resolve) => {
      const check = () => {
        if (worker.state !== 'activated' && worker.state !== 'redundant') return;
        worker.removeEventListener('statechange', check);
        resolve(worker.state === 'activated');
      };
      worker.addEventListener('statechange', check);
      check();
    });
  } catch {
    return false;
  }
}

// Start once on load, even if the user never opens Settings.
export const offlineReady = import.meta.env.PROD ? installOffline() : null;
