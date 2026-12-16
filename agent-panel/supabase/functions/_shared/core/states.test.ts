import { describe, expect, it } from 'vitest';
import {
    defineMachine, effectiveRunFlags, isValidRunBlock, runMachine, workItemMachine,
    type StateMachine,
} from './states.ts';

/** `from`dan izinli geçişlerle ulaşılabilen durumlar. */
const reachable = <S extends string>(machine: StateMachine<S>, from: S): Set<S> => {
    const seen = new Set<S>([from]);
    const queue = [from];
    while (queue.length) {
        for (const to of machine.next(queue.shift()!)) {
            if (!seen.has(to)) { seen.add(to); queue.push(to); }
        }
    }
    return seen;
};

const walk = <S extends string>(machine: StateMachine<S>, path: S[]) =>
    path.slice(1).map((to, i) => `${path[i]}→${to}:${machine.can(path[i], to)}`);

describe('iş öğesi durum makinesi', () => {
    const m = workItemMachine;
    const active = m.states.filter(s => !m.isTerminal(s));

    it('olağan akış baştan sona izinli, review dönüşü dahil', () => {
        const path = ['backlog', 'ready', 'claimed', 'in_progress', 'in_review', 'changes_requested',
            'in_progress', 'in_review', 'accepted', 'done'] as const;
        expect(walk(m, [...path]).filter(step => step.endsWith(':false'))).toEqual([]);
    });

    it('atlamalı geçişler geçersiz: kanıtsız bitti ve review atlama', () => {
        expect(m.classify('ready', 'done')).toBe('invalid');
        expect(m.classify('in_progress', 'done')).toBe('invalid');
        expect(m.classify('in_progress', 'accepted')).toBe('invalid');
        expect(m.classify('backlog', 'in_review')).toBe('invalid');
        expect(m.can('ready', 'done')).toBe(false);
    });

    it('her etkin durumdan engellenebilir ve iptal edilebilir', () => {
        for (const s of active) {
            if (s !== 'blocked') expect(m.classify(s, 'blocked'), s).toBe('flow');
            expect(m.classify(s, 'canceled'), s).toBe('flow');
        }
    });

    it('engel kalkınca kabul ya da bitti durumuna atlanamaz', () => {
        expect(m.classify('blocked', 'in_progress')).toBe('flow');
        expect(m.classify('blocked', 'accepted')).toBe('invalid');
        expect(m.classify('blocked', 'done')).toBe('invalid');
    });

    it('biten ya da iptal edilen iş yeniden açılabilir, ama doğrudan kabul edilemez', () => {
        expect(m.classify('done', 'ready')).toBe('reopen');
        expect(m.classify('canceled', 'in_progress')).toBe('reopen');
        expect(m.can('done', 'backlog')).toBe(true);
        expect(m.classify('done', 'accepted')).toBe('invalid');
        expect(m.classify('done', 'canceled')).toBe('invalid');
        expect(m.next('done')).toEqual(['backlog', 'ready', 'in_progress']);
    });

    it('aynı durum geçiş sayılmaz', () => {
        for (const s of m.states) {
            expect(m.classify(s, s)).toBe('same');
            expect(m.can(s, s)).toBe(false);
        }
    });

    it('kabul edilen iş yalnız biter, engellenir ya da iptal edilir', () => {
        expect(m.next('accepted')).toEqual(['done', 'blocked', 'canceled']);
    });

    it('çıkmaz durum yok: her durum backlog’dan ulaşılabilir ve her etkin durum bitebilir', () => {
        expect([...reachable(m, 'backlog')].sort()).toEqual([...m.states].sort());
        for (const s of active) expect(reachable(m, s).has('done'), s).toBe(true);
    });

    it('bilinen durumları tanır', () => {
        expect(m.is('in_review')).toBe(true);
        expect(m.is('In Review')).toBe(false);
        expect(m.is(3)).toBe(false);
    });
});

describe('koşu durum makinesi', () => {
    const m = runMachine;

    it('olağan akış: sıra, çalışma, engel, devam bekleme, başarı', () => {
        const path = ['queued', 'working', 'blocked', 'working', 'awaiting_followup', 'working', 'succeeded'] as const;
        expect(walk(m, [...path]).filter(step => step.endsWith(':false'))).toEqual([]);
    });

    it('biten koşu yeniden açılamaz', () => {
        for (const end of m.terminal) {
            expect(m.next(end), end).toEqual([]);
            for (const to of m.states) {
                expect(m.can(end, to), `${end}→${to}`).toBe(false);
                expect(m.classify(end, to), `${end}→${to}`).toBe(end === to ? 'same' : 'invalid');
            }
        }
    });

    it('geri dönüş yok: çalışan koşu sıraya dönmez', () => {
        expect(m.classify('working', 'queued')).toBe('invalid');
        expect(m.classify('awaiting_followup', 'queued')).toBe('invalid');
    });

    it('her etkin durum bir bitişe ulaşabilir', () => {
        for (const s of m.states.filter(x => !m.isTerminal(x))) {
            expect([...reachable(m, s)].some(x => m.isTerminal(x)), s).toBe(true);
        }
    });

    it('engel nedeni yalnız blocked durumunda ve bilinen değerlerden', () => {
        expect(isValidRunBlock('blocked', 'approval')).toBe(true);
        expect(isValidRunBlock('blocked', 'budget')).toBe(true);
        expect(isValidRunBlock('blocked')).toBe(false);
        expect(isValidRunBlock('blocked', 'other')).toBe(false);
        expect(isValidRunBlock('working')).toBe(true);
        expect(isValidRunBlock('working', null)).toBe(true);
        expect(isValidRunBlock('working', 'approval')).toBe(false);
    });

    it('bayraklar tekilleşir, bilinmeyenler düşer; bitmiş koşuda bayrak kalmaz', () => {
        expect(effectiveRunFlags('working', ['retrying', 'stale', 'stale', 'x'])).toEqual(['stale', 'retrying']);
        expect(effectiveRunFlags('blocked', [])).toEqual([]);
        expect(effectiveRunFlags('succeeded', ['stale'])).toEqual([]);
        expect(effectiveRunFlags('expired', ['retrying'])).toEqual([]);
    });
});

describe('durum makinesi tanımı', () => {
    it('hatalı tanımı kurulurken reddeder', () => {
        expect(() => defineMachine({ states: ['a', 'b'], terminal: ['b'], flow: { a: ['c' as 'a'], b: [] } }))
            .toThrow(/bilinmeyen durum "c"/);
        expect(() => defineMachine({ states: ['a', 'b'], terminal: ['b'], flow: { a: ['b'], b: ['a'] } }))
            .toThrow(/bitmiş durumun akışı/);
        expect(() => defineMachine({ states: ['a', 'b'], terminal: ['b'], flow: { a: ['b'], b: [] }, reopenTo: ['b'] }))
            .toThrow(/yeniden açılış bitmiş/);
    });

    it('yeniden açılışı olmayan makinede bitmiş durum kapalıdır', () => {
        const m = defineMachine({ states: ['a', 'b'], terminal: ['b'], flow: { a: ['b'], b: [] } });
        expect(m.classify('a', 'b')).toBe('flow');
        expect(m.classify('b', 'a')).toBe('invalid');
    });
});
