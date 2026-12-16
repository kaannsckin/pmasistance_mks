import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createPrivateTermMatcher, foldWord, hashTerms, isTextContent, parseDigests, wordForms } from './private-terms.mjs';

// Sentetik terimler; check-public-data.test.ts depoyu başka (rastgele) bir terimle tarar
const ozet = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const eslestirici = (...terimler: string[]) => createPrivateTermMatcher(terimler.map(t => ozet(foldWord(t))));

describe('özel terim katlaması', () => {
    it('büyük/küçük harf, Türkçe harfler ve aksanlar aynı biçime iner', () => {
        expect(foldWord('KARAKAPLAN')).toBe('karakaplan');
        expect(foldWord('İŞÇİ')).toBe('isci');
        expect(foldWord('ışık')).toBe('isik');
        expect(foldWord('ÇAĞRI')).toBe('cagri');
        expect(foldWord('Ünlü')).toBe('unlu');
        expect(foldWord('Ünlü'.normalize('NFD'))).toBe('unlu');
    });

    it('camelCase, kısaltma ve rakam sınırlarında parçalar ve parça birleşimleri aranır', () => {
        expect(wordForms('KaraKaplanPano')).toEqual(expect.arrayContaining(['karakaplanpano', 'karakaplan', 'kaplan', 'kaplanpano', 'pano']));
        expect(wordForms('HTMLKaplan')).toEqual(expect.arrayContaining(['html', 'kaplan']));
        expect(wordForms('kaplan2go')).toEqual(expect.arrayContaining(['kaplan', '2', 'go', 'kaplan2go']));
    });

    it('çok parçalı öbek (base64 gibi) yalnız bütün olarak aranır', () => {
        expect(wordForms('aBcDeFgHiJkLmNoPqR')).toEqual(['abcdefghijklmnopqr']);
    });
});

describe('özel terim eşleştirici', () => {
    it('terimi sözcük olarak bulur, sırasını ve ilk satırını verir', () => {
        const m = eslestirici('karakaplan', 'mavibalina');
        const bulgu = m.find('ilk satır\nimport { KaraKaplanPano } from "./x";\nMAVIBALINA ve Karakaplan\'ın notu');
        expect([...bulgu]).toEqual([[1, 2], [2, 3]]);
    });

    it('ayraçlı ve kesme işaretli yazımları bulur', () => {
        const m = eslestirici('karakaplan');
        for (const metin of ['ornek/karakaplan-app', 'kara_x KARAKAPLAN_APP', 'Karakaplan\'ın', 'karakaplan.supabase.co', '"karakaplan"']) {
            expect(m.find(metin).has(1), metin).toBe(true);
        }
    });

    it('başka bir sözcüğün içinde geçen terimi eşlemez', () => {
        const m = eslestirici('kaplan');
        for (const metin of ['kaplanmak', 'yokaplan', 'kaplanlar', 'Kaplanlik']) expect(m.find(metin).size, metin).toBe(0);
    });

    it('kısa terimi (en çok 3 karakter) depoda arar, derleme çıktısında aramaz', () => {
        const m = eslestirici('kpz', 'karakaplan', 'Q7x');
        expect(m.shortCount).toBe(2);
        const metin = 'const kpz = KaraKaplan + q7x;';
        expect([...m.find(metin).keys()]).toEqual([1, 2, 3]);
        expect([...m.find(metin, { withShort: false }).keys()]).toEqual([2]);
    });

    it('listedeki bir özet metinde yazılıysa bildirir', () => {
        const d = ozet('karakaplan');
        const m = createPrivateTermMatcher([d]);
        expect(m.leaksDigest(`X=${d.toUpperCase()},abc`)).toBe(true);
        expect(m.leaksDigest(`X=${ozet('baska')}`)).toBe(false);
        expect(m.leaksDigest(`X=0${d}`)).toBe(false); // daha uzun onaltılık dizinin parçası özet sayılmaz
    });

    it('ikili içerik sözcük taramasına girmez', () => {
        expect(isTextContent(Buffer.from('düz metin'))).toBe(true);
        expect(isTextContent(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x6c, 0x65, 0x65]))).toBe(false);
    });
});

describe('özet listesi', () => {
    it('virgül ya da boşlukla ayrılır, büyük harf kabul edilir; boşsa tarama yok', () => {
        const a = ozet('a'), b = ozet('b');
        expect(parseDigests(`${a.toUpperCase()}, ${b}\n`)).toEqual([a, b]);
        expect(parseDigests('')).toBeNull();
        expect(parseDigests(undefined)).toBeNull();
        expect(parseDigests(' ,\n')).toBeNull();
    });

    it('geçersiz öğeyi değerini yazmadan sırasıyla bildirir', () => {
        expect(() => parseDigests(`${ozet('a')},karakaplan`)).toThrow(/geçersiz özet: #2 /);
        try { parseDigests('karakaplan'); } catch (e) { expect((e as Error).message).not.toContain('karakaplan'); }
    });

    it('terimlerden özet üretir: katlanmış biçimin özeti, sıra korunur, tekrar atılır', () => {
        const { digests, errors } = hashTerms('# yorum\nKaraKaplan\n\nmavibalina\nKARAKAPLAN\n');
        expect(errors).toEqual([]);
        expect(digests).toEqual([ozet('karakaplan'), ozet('mavibalina')]);
    });

    it('birleşik ya da çok kısa terimi reddeder', () => {
        const { digests, errors } = hashTerms('kara kaplan\nkara-kaplan\nab\nkaraKaplan');
        expect(errors).toHaveLength(3);
        expect(errors.join(' ')).not.toMatch(/\bkara\b|kaplan/i); // "karakter" sözcüğü geçer
        expect(digests).toEqual([ozet('karakaplan')]);
    });

    it('üretilen özetle eşleştirici terimi bulur', () => {
        const m = createPrivateTermMatcher(hashTerms('KaraKaplan').digests);
        expect(m.find('const karaKaplanApi = 1').has(1)).toBe(true);
    });
});
