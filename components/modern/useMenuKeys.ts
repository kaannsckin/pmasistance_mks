import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { menuTriggerOf } from '../useModalFocus';

/**
 * Açılır menü klavye ve odak davranışı (WAI-ARIA menü düğmesi kalıbı; UI-ERS-17, UI-ERS-08).
 *
 *  - Açılınca odak ilk öğeye geçer.
 *  - ↓ / ↑ öğeler arasında döner, Home / End ilk ve son öğeye gider.
 *  - Esc menüyü kapatır, odak açan düğmeye döner.
 *  - Tab menüyü kapatır; odak açan düğmenin ardındaki öğeye geçer (menüde takılmaz, arkasına kaçmaz).
 *  - Menü dışına tıklamak menüyü kapatır ve tıklama yerine ulaşır (eskiden saydam örtü ilk tıklamayı yutuyordu).
 *  - Bir öğe seçilip menü kapanınca odak sayfanın başına düşmez, açan düğmeye döner (öğe bir pencere açtıysa
 *    pencere odağı alır).
 *
 * Tuşlar menünün kendisinde dinlenir ve yayılmaz: menü bir pencerenin içindeyse Esc yalnız menüyü kapatır.
 */

const ITEMS = '[role="menuitem"]:not([disabled]), [role="menuitemradio"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled])';

/** Odak öğeye geçer; menü kayıyorsa öğe görünür alana getirilir (sayfa kaydırılmaz) */
const focusItem = (el: HTMLElement | undefined) => {
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest' });
};

const isVisible = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
};

export const useMenuKeys = (ref: React.RefObject<HTMLElement | null>, open: boolean, onClose: () => void): void => {
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    useEffect(() => {
        if (!open) return;
        const menu = ref.current;
        if (!menu) return;
        const a = document.activeElement;
        const trigger = a instanceof HTMLElement && a !== document.body && !menu.contains(a) ? a : menuTriggerOf(menu);
        const items = () => [...menu.querySelectorAll<HTMLElement>(ITEMS)].filter(isVisible);
        const back = () => { if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
        focusItem(items()[0]);

        const onKey = (e: KeyboardEvent) => {
            const list = items();
            const i = list.indexOf(document.activeElement as HTMLElement);
            let next = -1;
            if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % list.length;
            else if (e.key === 'ArrowUp') next = i < 0 ? list.length - 1 : (i - 1 + list.length) % list.length;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = list.length - 1;
            else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                back();
                closeRef.current();
                return;
            } else if (e.key === 'Tab') {
                // Varsayılan Tab, açan düğmeden devam eder
                back();
                closeRef.current();
                return;
            } else return;
            e.preventDefault();
            e.stopPropagation();
            focusItem(list[next]);
        };
        const onPointer = (e: PointerEvent) => {
            const t = e.target as Node | null;
            if (!t || menu.contains(t) || trigger?.contains(t)) return;
            closeRef.current();
        };
        menu.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onPointer, true);
        return () => {
            menu.removeEventListener('keydown', onKey);
            document.removeEventListener('pointerdown', onPointer, true);
            const now = document.activeElement;
            if (!now || now === document.body || menu.contains(now)) back();
        };
    }, [ref, open]);
};

/**
 * Sekme listesi (role="tablist") klavye davranışı (WAI-ARIA sekmeler kalıbı; UI-ERS-08):
 * ← / → sekmeler arasında döner, Home / End ilk ve son sekmeye gider; sekme odak alınca seçilir
 * (menü açan sekme yalnız odak alır, Enter ya da ↓ ile açılır). Tab sırasında yalnız seçili sekme
 * durak olur, öteki sekmeler okla gezilir.
 */
export const useTablistKeys = (ref: React.RefObject<HTMLElement | null>, enabled = true): void => {
    // Her çizimden sonra: yalnız seçili (yoksa ilk) sekme Tab durağı
    useLayoutEffect(() => {
        const list = ref.current;
        if (!enabled || !list) return;
        const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')].filter(t => t.closest('[role="tablist"]') === list);
        if (!tabs.length) return;
        const focused = tabs.find(t => t === document.activeElement);
        const stop = focused || tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0];
        tabs.forEach(t => { t.tabIndex = t === stop ? 0 : -1; });
    });

    useEffect(() => {
        const list = ref.current;
        if (!enabled || !list) return;
        const onKey = (e: KeyboardEvent) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
            const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])')].filter(t => t.closest('[role="tablist"]') === list && isVisible(t));
            const i = tabs.indexOf(e.target as HTMLElement);
            if (i < 0) return;
            e.preventDefault();
            e.stopPropagation();
            const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1
                : (i + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
            const target = tabs[n];
            tabs.forEach(t => { t.tabIndex = t === target ? 0 : -1; });
            target.focus();
            if (!target.hasAttribute('aria-haspopup') && target.getAttribute('aria-selected') !== 'true') target.click();
        };
        list.addEventListener('keydown', onKey);
        return () => list.removeEventListener('keydown', onKey);
    }, [ref, enabled]);
};
