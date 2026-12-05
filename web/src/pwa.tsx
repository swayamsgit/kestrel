import React, { useEffect, useState } from 'react';

type Ev = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
// Registers the service worker on https, offers install, and shows offline state.
export function PwaChip() {
    const [ready, setReady] = useState(false);
    const [offline, setOffline] = useState(!navigator.onLine);
    const [ev, setEv] = useState<Ev | null>(null);
    useEffect(() => {
        if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => setReady(true)).catch(() => undefined);
        const bi = (e: Event) => { e.preventDefault(); setEv(e as Ev); };
        const on = () => setOffline(false), off = () => setOffline(true);
        window.addEventListener('beforeinstallprompt', bi); window.addEventListener('online', on); window.addEventListener('offline', off);
        return () => { window.removeEventListener('beforeinstallprompt', bi); window.removeEventListener('online', on); window.removeEventListener('offline', off); };
    }, []);
    return <>
        {ev && <button type="button" id="pwa-install" className="ks-kbtn" onClick={async () => { await ev.prompt(); setEv(null); }}>Install</button>}
        <span id="pwa-state" className="ks-pwa" role="status" aria-live="polite">{offline ? 'Offline' : ready ? 'Works offline' : ''}</span>
    </>;
}
