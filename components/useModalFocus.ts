import React, { useEffect, useRef } from 'react';

/**
 * Açılır pencere odak yönetimi (UI-ERS-01, UI-ERS-06, UI-ERS-07, UI-ERS-08, UI-ERS-15).
 *
 *  - Açılınca odak pencereye girer (içeride zaten odaklanan bir alan yoksa pencerenin kendisi):
 *    ekran okuyucu pencere başlığını okur, klavye kullanıcısı arka plandaki 3–52 durağı geçmez.
 *  - Tab ve Shift+Tab pencerenin içinde döner; arka sayfaya kaçmaz.
 *  - Esc kapatır (onClose verildiyse).
 *  - Kapanınca odak pencereyi açan öğeye döner; sayfanın başına düşmez. Pencere bir menü satırından
 *    açıldıysa (ör. Diğer › Ayarlar) menü kapanınca satır sayfadan kalkar; odak o zaman menüyü açan
 *    düğmeye döner (UI-ERS-01). Altta açık kalan bir pencere varsa (ör. takvimin üstündeki uyarı)
 *    odak onun arkasına değil, o pencereye döner.
 *
 * Üstte başka bir pencere ya da palet açıksa (odak bu pencerenin dışında bir öğedeyse) bu pencere
 * Esc'e de Tab'a da karışmaz.
 */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Menü satırı için menüyü açan düğme: aria-controls ile bağlıysa o, değilse açık (aria-expanded) menü düğmesi */
export const menuTriggerOf = (el: HTMLElement): HTMLElement | null => {
    const menu = el.closest<HTMLElement>('[role="menu"]');
    if (!menu) return null;
    if (menu.id) {
        const byId = [...document.querySelectorAll<HTMLElement>('[aria-controls]')].find(t => t.getAttribute('aria-controls') === menu.id);
        if (byId) return byId;
    }
    const open = [...document.querySelectorAll<HTMLElement>('[aria-haspopup][aria-expanded="true"]')].filter(t => !menu.contains(t));
    return open.find(t => t.parentElement?.contains(menu)) || open[open.length - 1] || null;
};

const isVisible = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

export const useModalFocus = (ref: React.RefObject<HTMLElement | null>, onClose?: () => void, active = true): void => {
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    // Açan öğe çizim anında yakalanır: içerideki bir alanın autoFocus'u (ör. görev adı) efektten önce
    // odağı alır; efektte okunsa açan düğme kaybolur ve kapanışta odak sayfanın başına düşerdi
    const openerRef = useRef<HTMLElement | null>(null);
    const fallbackRef = useRef<HTMLElement | null>(null);
    const wasActive = useRef(false);
    if (active && !wasActive.current && typeof document !== 'undefined') {
        const a = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        openerRef.current = a;
        fallbackRef.current = a ? menuTriggerOf(a) : null;
    }
    wasActive.current = active;

    useEffect(() => {
        if (!active) return;
        const root = ref.current;
        if (!root) return;
        const captured = openerRef.current;
        const opener = captured && !root.contains(captured) ? captured : null;
        const fallback = fallbackRef.current && !root.contains(fallbackRef.current) ? fallbackRef.current : null;
        if (!root.contains(document.activeElement)) {
            if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
            root.focus({ preventScroll: true });
        }
        const focusables = () => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isVisible);
        // Odak başka bir açılır öğedeyse (ör. komut paleti) bu pencere karışmaz
        const ownsFocus = () => {
            const a = document.activeElement;
            return !a || a === document.body || root.contains(a);
        };
        const onKey = (e: KeyboardEvent) => {
            if (!ownsFocus()) return;
            if (e.key === 'Escape' && closeRef.current) {
                e.preventDefault();
                closeRef.current();
                return;
            }
            if (e.key !== 'Tab') return;
            const items = focusables();
            if (!items.length) { e.preventDefault(); root.focus(); return; }
            const first = items[0];
            const last = items[items.length - 1];
            const a = document.activeElement;
            if (e.shiftKey && (a === first || a === root || !root.contains(a))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && (a === last || !root.contains(a))) { e.preventDefault(); first.focus(); }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            const back = opener?.isConnected ? opener : fallback?.isConnected ? fallback : null;
            const under = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].filter(m => m !== root && !root.contains(m)).pop();
            if (under && !(back && under.contains(back))) {
                if (!under.hasAttribute('tabindex')) under.setAttribute('tabindex', '-1');
                under.focus({ preventScroll: true });
                return;
            }
            back?.focus({ preventScroll: true });
        };
    }, [ref, active]);
};
