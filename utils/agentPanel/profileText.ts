import { profilDogrula, yolYaz, type ProjectProfile } from '../../agent-panel/supabase/functions/_shared/core/profil.ts';

/**
 * Profil düzenleyicinin metni (JSON) → doğrulanmış profil ya da satırlı hatalar. Doğrulayıcı alan yoluyla
 * (`boards[0].stateMap.Bitti`) konuşur; burada yol metindeki satıra çevrilir. `JSON.parse` yazım yanlışının yerini
 * tarayıcıya göre değişen İngilizce iletiyle verir ve tekrarlanan alanı sessizce yutar; ikisi de burada yakalanır.
 */

export interface ProfileError {
    /** 1'den başlar */
    line: number;
    /** Alan yolu; profilin kendisi ya da yazım yanlışıysa boş */
    path: string;
    message: string;
}

export type ProfileTextResult = { ok: true; profile: ProjectProfile } | { ok: false; errors: ProfileError[] };

class SyntaxFault extends Error {
    readonly offset: number;

    constructor(offset: number, message: string) {
        super(message);
        this.offset = offset;
    }
}

const STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
const SCALAR = /(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)(?![\w.+-])/y;

/** Her alanın metindeki yerini (yol → konum) ve tekrarlanan alanları bulur. */
const locate = (text: string): { offsets: Map<string, number>; duplicates: { path: string; offset: number }[] } => {
    const offsets = new Map<string, number>();
    const duplicates: { path: string; offset: number }[] = [];
    let i = 0;
    const space = () => { while (/[ \t\r\n]/.test(text[i] ?? '')) i++; };
    const token = (pattern: RegExp): string | null => {
        pattern.lastIndex = i;
        const found = pattern.exec(text)?.[0] ?? null;
        if (found !== null) i += found.length;
        return found;
    };
    const name = (): string => {
        const start = i;
        const raw = token(STRING);
        if (raw === null) throw new SyntaxFault(start, text[start] === '"' ? 'Tırnak kapanmamış ya da geçersiz kaçış (\\) var.' : 'Alan adı çift tırnak içinde olmalı.');
        return JSON.parse(raw) as string;
    };
    /** Öğeler arasında virgül; kapanışta `true`. */
    const closes = (end: string): boolean => {
        space();
        if (text[i] === end) { i++; return true; }
        if (text[i] !== ',') throw new SyntaxFault(i, i >= text.length ? `Metin bitti; "${end}" bekleniyordu.` : `"," ya da "${end}" bekleniyordu.`);
        const comma = i++;
        space();
        if (text[i] === end) throw new SyntaxFault(comma, `Son öğeden sonra virgül olmaz.`);
        return false;
    };
    const value = (path: readonly (string | number)[]): void => {
        space();
        const start = i;
        if (!offsets.has(yolYaz(path))) offsets.set(yolYaz(path), start);
        if (path.length > 20) throw new SyntaxFault(start, 'Çok derin iç içe değer.');
        if (text[i] === '{') {
            i++;
            space();
            if (text[i] === '}') { i++; return; }
            const seen = new Set<string>();
            do {
                space();
                const at = i;
                const key = name();
                const child = [...path, key];
                if (seen.has(key)) duplicates.push({ path: yolYaz(child), offset: at });
                seen.add(key);
                offsets.set(yolYaz(child), at);
                space();
                if (text[i] !== ':') throw new SyntaxFault(i, 'Alan adından sonra ":" bekleniyordu.');
                i++;
                value(child);
            } while (!closes('}'));
        } else if (text[i] === '[') {
            i++;
            space();
            if (text[i] === ']') { i++; return; }
            let n = 0;
            do value([...path, n++]); while (!closes(']'));
        } else if (text[i] === '"') {
            name();
        } else if (token(SCALAR) === null) {
            throw new SyntaxFault(i, i >= text.length ? 'Metin bitti; bir değer bekleniyordu.' : 'Değer okunamadı: metinler çift tırnak içinde yazılır.');
        }
    };
    value([]);
    space();
    if (i < text.length) throw new SyntaxFault(i, 'Profil bittikten sonra fazladan metin var.');
    return { offsets, duplicates };
};

export const readProfileText = (text: string): ProfileTextResult => {
    const lineOf = (offset: number): number => text.slice(0, offset).split('\n').length;
    let places: ReturnType<typeof locate>;
    try {
        places = locate(text);
    } catch (e) {
        if (!(e instanceof SyntaxFault)) throw e;
        return { ok: false, errors: [{ line: lineOf(e.offset), path: '', message: e.message }] };
    }
    /** Eksik alanın kendi yeri yoktur: en yakın üst alanın satırı. */
    const offsetOf = (path: string): number => {
        for (let p = path; p; p = p.replace(/(?:\.[^.[\]"]+|\[(?:\d+|"(?:[^"\\]|\\.)*")\]|^[^.[\]"]+)$/, '')) {
            const found = places.offsets.get(p);
            if (found !== undefined) return found;
        }
        return places.offsets.get('') ?? 0;
    };
    const result = profilDogrula(JSON.parse(text));
    const errors = [
        ...places.duplicates.map(d => ({ line: lineOf(d.offset), path: d.path, message: 'Alan iki kez yazılmış.' })),
        ...(!('hatalar' in result) ? [] : result.hatalar.map(h => ({ line: lineOf(offsetOf(h.yol)), path: h.yol, message: h.ileti }))),
    ].sort((a, b) => a.line - b.line);
    return 'profil' in result && !errors.length ? { ok: true, profile: result.profil } : { ok: false, errors };
};

export const formatProfile = (profile: unknown): string => JSON.stringify(profile, null, 2);
