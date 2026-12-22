import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatProfile, readProfileText } from './profileText';

const ORNEK = JSON.parse(readFileSync('agent-panel/supabase/functions/_shared/core/fixtures/ornek-profil.json', 'utf8'));
const hatalar = (metin: string) => {
    const sonuc = readProfileText(metin);
    return 'errors' in sonuc ? sonuc.errors.map(e => [e.line, e.path, e.message]) : [];
};

describe('profil metni', () => {
    it('geçerli profili olduğu gibi okur', () => {
        const sonuc = readProfileText(formatProfile(ORNEK));
        expect(sonuc).toEqual({ ok: true, profile: ORNEK });
    });

    it('doğrulayıcının hatasını alanın satırına bağlar', () => {
        const metin = formatProfile({ ...ORNEK, boards: [{ ...ORNEK.boards[0], stateMap: { 'Yapılacak': 'ready', 'Bitti!': 'bitti' } }], fazla: 1 });
        const satirlar = metin.split('\n');
        const bul = (parca: string) => satirlar.findIndex(s => s.includes(parca)) + 1;
        expect(hatalar(metin).map(([satir, yol]) => [satir, yol])).toEqual([
            [bul('"Bitti!"'), 'boards[0].stateMap["Bitti!"]'], [bul('"fazla"'), 'fazla'],
        ]);
    });

    it('eksik alan en yakın üst alanın satırında gösterilir', () => {
        expect(hatalar('{\n  "repos": ["o/r"],\n  "boards": [\n    { "path": "a.md",\n      "format": "table" }\n  ]\n}').map(([s, y]) => [s, y])).toEqual([[4, 'boards[0].columns']]);
        expect(hatalar('\n{}').map(([s, y]) => [s, y])).toEqual([[2, 'repos']]);
        expect(hatalar('{\n"repos": ["o/r"],\n"boards": [{ "path": "a.md", "format": "table", "columns": {"title": "T", "state": "D"},\n"stateMap": {\n"x.y [1]": "yok" } }] }')
            .map(([s, y]) => [s, y])).toEqual([[5, 'boards[0].stateMap["x.y [1]"]']]);
    });

    it.each([
        ['{\n  "repos": ["o/r"],\n}', 2, 'virgül olmaz'],
        ['{\n  "repos": ["o/r"]\n  "doneRule": "merged"\n}', 3, 'bekleniyordu'],
        ['{\n  repos: []\n}', 2, 'çift tırnak'],
        ['{\n  "repos": [\'o/r\']\n}', 2, 'Değer okunamadı'],
        ['{ "repos": ["o/r"]', 1, 'Metin bitti'],
        ['{ "workItemKey": { "patterns": ["\\d+"] } }', 1, 'geçersiz kaçış'],
        ['{ "repos"\n["o/r"] }', 2, '":" bekleniyordu'],
        ['', 1, 'Metin bitti'],
        ['{}\n{}', 2, 'fazladan'],
        ['{ "a": 01 }', 1, 'okunamadı'],
        ['{ "a": [1,] }', 1, 'virgül olmaz'],
    ])('yazım yanlışı satırıyla ve Türkçe bildirilir (%#)', (metin, satir, parca) => {
        expect(() => JSON.parse(metin)).toThrow();
        const [[s, yol, ileti], ...diger] = hatalar(metin);
        expect([s, yol, diger.length]).toEqual([satir, '', 0]);
        expect(ileti).toContain(parca);
    });

    it('iki kez yazılan alan hatadır; JSON.parse bunu yutardı', () => {
        expect(hatalar('{\n"repos": ["o/r"],\n"repos": ["o/x"]\n}')).toEqual([[3, 'repos', 'Alan iki kez yazılmış.']]);
    });

    it('JSON.parse ile aynı metinleri kabul eder', () => {
        for (const metin of ['{"a":-1.5e+3,"b":[true,false,null,"\\u00fc\\n"],"c":{}, "d":[]}', '[]', '"x"', ' 0 ', '{"a":{"b":[[1],[2,3]]}}']) {
            expect(() => JSON.parse(metin)).not.toThrow();
            expect(hatalar(metin).some(([, , ileti]) => /bekleniyordu|okunamadı|fazladan|virgül|tırnak/.test(String(ileti))), metin).toBe(false);
        }
    });
});
