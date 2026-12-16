/**
 * Ortak durum makineleri: iş öğesi ve koşu (docs/AJAN_PANELI.md › Veri modeli).
 *
 * Panel önce gözlemcidir: kaynağın söylediği durum her zaman kaydedilir. `classify` bir geçişi
 * sınıflandırır; `invalid` geçiş reddedilmez, sinyal adayıdır (ör. kanıtsız "bitti"). `can` ise
 * panelin kendi yazacağı geçişler (M5) için katı denetimdir.
 */

export type TransitionKind = 'same' | 'flow' | 'reopen' | 'invalid';

export interface StateMachine<S extends string> {
    readonly states: readonly S[];
    readonly terminal: ReadonlySet<S>;
    is(value: unknown): value is S;
    isTerminal(state: S): boolean;
    /** `from` durumundan izinli hedefler (akış + yeniden açılış), `states` sırasıyla. */
    next(from: S): readonly S[];
    classify(from: S, to: S): TransitionKind;
    can(from: S, to: S): boolean;
}

interface MachineSpec<S extends string> {
    states: readonly S[];
    terminal: readonly S[];
    /** Etkin (bitmemiş) durumlardan izinli hedefler. */
    flow: Readonly<Record<S, readonly S[]>>;
    /** Her etkin durumdan (kendisi dışında) gidilebilen hedefler. */
    fromAnyActive?: readonly S[];
    /** Bitmiş durumdan yeniden açılışta gidilebilen hedefler; yoksa bitmiş durum kapalıdır. */
    reopenTo?: readonly S[];
}

export const defineMachine = <S extends string>(spec: MachineSpec<S>): StateMachine<S> => {
    const known = new Set<string>(spec.states);
    const terminal = new Set<S>(spec.terminal);
    const check = (state: string, where: string) => {
        if (!known.has(state)) throw new Error(`Durum makinesi: bilinmeyen durum "${state}" (${where})`);
    };
    spec.terminal.forEach(state => check(state, 'terminal'));
    (spec.fromAnyActive ?? []).forEach(state => check(state, 'fromAnyActive'));
    (spec.reopenTo ?? []).forEach(state => {
        check(state, 'reopenTo');
        if (terminal.has(state)) throw new Error(`Durum makinesi: yeniden açılış bitmiş duruma gidemez ("${state}")`);
    });

    const flow = new Map<S, Set<S>>();
    for (const state of spec.states) {
        const targets = spec.flow[state] ?? [];
        targets.forEach(target => check(target, `flow.${state}`));
        if (terminal.has(state)) {
            if (targets.length) throw new Error(`Durum makinesi: bitmiş durumun akışı olamaz ("${state}")`);
            continue;
        }
        const all = new Set<S>([...targets, ...(spec.fromAnyActive ?? [])]);
        all.delete(state);
        flow.set(state, all);
    }
    const reopen = new Set<S>(spec.reopenTo ?? []);

    const classify = (from: S, to: S): TransitionKind => {
        if (from === to) return 'same';
        if (terminal.has(from)) return reopen.has(to) ? 'reopen' : 'invalid';
        return flow.get(from)?.has(to) ? 'flow' : 'invalid';
    };

    return {
        states: spec.states,
        terminal,
        is: (value: unknown): value is S => typeof value === 'string' && known.has(value),
        isTerminal: state => terminal.has(state),
        next: from => spec.states.filter(to => {
            const kind = classify(from, to);
            return kind === 'flow' || kind === 'reopen';
        }),
        classify,
        can: (from, to) => {
            const kind = classify(from, to);
            return kind === 'flow' || kind === 'reopen';
        },
    };
};

// ── İş öğesi ────────────────────────────────────────────────────────────────

export const WORK_ITEM_STATES = [
    'backlog', 'ready', 'claimed', 'in_progress', 'in_review', 'changes_requested', 'accepted', 'done',
    'blocked', 'canceled',
] as const;
export type WorkItemState = typeof WORK_ITEM_STATES[number];

/**
 * `accepted`: profildeki "bitti" kuralı karşılandı (ör. merge + CI yeşil); `done`: kaynakta kapandı.
 * Engel kalkınca iş kaldığı yere döner ama `accepted` ya da `done`a atlayamaz. Biten ya da iptal
 * edilen iş yeniden açılabilir.
 */
export const workItemMachine: StateMachine<WorkItemState> = defineMachine<WorkItemState>({
    states: WORK_ITEM_STATES,
    terminal: ['done', 'canceled'],
    flow: {
        backlog: ['ready'],
        ready: ['backlog', 'claimed'],
        claimed: ['ready', 'in_progress'],
        in_progress: ['ready', 'in_review'],
        in_review: ['in_progress', 'changes_requested', 'accepted'],
        changes_requested: ['in_progress', 'in_review'],
        accepted: ['done'],
        blocked: ['backlog', 'ready', 'claimed', 'in_progress', 'in_review', 'changes_requested'],
        done: [],
        canceled: [],
    },
    fromAnyActive: ['blocked', 'canceled'],
    reopenTo: ['backlog', 'ready', 'in_progress'],
});

// ── Koşu ────────────────────────────────────────────────────────────────────

export const RUN_STATES = [
    'queued', 'working', 'blocked', 'awaiting_followup', 'succeeded', 'failed', 'canceled', 'expired', 'rejected',
] as const;
export type RunState = typeof RUN_STATES[number];

export const RUN_BLOCK_REASONS = ['approval', 'input', 'auth', 'plan', 'budget'] as const;
export type RunBlockReason = typeof RUN_BLOCK_REASONS[number];

/**
 * Biten koşu yeniden açılmaz: bitmiş koşudan sonra gelen olay yeni bir koşu ya da deneme başlatır
 * (koşu birleştirme, AP-2.7). `awaiting_followup`: tur bitti, devam mesajı bekleniyor.
 */
export const runMachine: StateMachine<RunState> = defineMachine<RunState>({
    states: RUN_STATES,
    terminal: ['succeeded', 'failed', 'canceled', 'expired', 'rejected'],
    flow: {
        queued: ['working', 'blocked', 'failed', 'canceled', 'expired', 'rejected'],
        working: ['blocked', 'awaiting_followup', 'succeeded', 'failed', 'canceled', 'expired'],
        blocked: ['working', 'failed', 'canceled', 'expired', 'rejected'],
        awaiting_followup: ['working', 'succeeded', 'canceled', 'expired'],
        succeeded: [],
        failed: [],
        canceled: [],
        expired: [],
        rejected: [],
    },
});

/** `blocked` koşunun bir nedeni olmalı; başka durumda neden olmaz. */
export const isValidRunBlock = (state: RunState, reason?: string | null): boolean =>
    state === 'blocked'
        ? (RUN_BLOCK_REASONS as readonly string[]).includes(reason ?? '')
        : reason === undefined || reason === null;

// `stale` ve `retrying` durum değil bayraktır; bitmiş koşuda anlamları yoktur.
export const RUN_FLAGS = ['stale', 'retrying'] as const;
export type RunFlag = typeof RUN_FLAGS[number];

/** Bilinen bayrakları tekilleştirip sabit sırada döner; bitmiş koşuda boş döner. */
export const effectiveRunFlags = (state: RunState, flags: readonly string[]): RunFlag[] =>
    runMachine.isTerminal(state) ? [] : RUN_FLAGS.filter(flag => flags.includes(flag));
