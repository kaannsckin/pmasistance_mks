import { useEffect, useState } from 'react';

/**
 * Yeni sürüm denetimi: yayındaki index.html'in ana betiği, açık sayfanın yüklediği betikten
 * farklıysa yeni sürüm yayınlanmıştır. Uzun süre açık kalan sekme eski kodla çalışıp buluta
 * eski biçimde veri yazmasın diye kullanıcıya "Yenile" uyarısı gösterilir.
 */
export const mainScriptOf = (html: string): string | null => {
    const m = /<script[^>]+type="module"[^>]+src="([^"]*\/assets\/index-[^"]+\.js)"/i.exec(html) || /src="([^"]*\/assets\/index-[^"]+\.js)"/i.exec(html);
    return m ? m[1].replace(/^https?:\/\/[^/]+/, '') : null;
};

const currentScript = (): string | null => {
    if (typeof document === 'undefined') return null;
    const el = [...document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')].find(s => /\/assets\/index-[^/]+\.js$/.test(s.src));
    return el ? new URL(el.src).pathname : null;
};

export const useAppUpdate = (intervalMs = 5 * 60_000): boolean => {
    const [available, setAvailable] = useState(false);
    useEffect(() => {
        const mine = currentScript();
        if (!mine || typeof fetch === 'undefined') return; // geliştirme sunucusu: betik adı karmasız
        let stopped = false;
        const check = async () => {
            try {
                const res = await fetch(`/index.html?v=${Date.now()}`, { cache: 'no-store' });
                if (!res.ok) return;
                const latest = mainScriptOf(await res.text());
                if (!stopped && latest && latest !== mine) setAvailable(true);
            } catch { /* çevrimdışı */ }
        };
        const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
        const id = window.setInterval(() => void check(), intervalMs);
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('focus', onVisible);
        void check();
        return () => { stopped = true; window.clearInterval(id); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible); };
    }, [intervalMs]);
    return available;
};
