import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esitle, GECMIS_GUN, type EsitlemeDeposu, type EsitlemeDurumu, type EsitlemeKaynagi } from './esitleme.ts';
import type { InboxKaydi } from './githubAlis.ts';
import { GithubHatasi, type GithubIstemcisi } from './githubApi.ts';
import { githubNormallestir } from './githubBagdastirici.ts';
import { profilDogrula } from './profil.ts';

const PROFIL = JSON.parse(readFileSync(new URL('./fixtures/ornek-profil.json', import.meta.url), 'utf8'));
const DEPO = 'ornek-kurum/ornek-uygulama';
const SIMDI = Date.parse('2026-12-05T10:00:00Z');
const GUN = 86_400_000;
const gunOnce = (n: number): string => new Date(SIMDI - n * GUN).toISOString();
const kisi = { login: 'ornek-gelistirici', type: 'User' };

const commit = (sha: string, message = 'GRV-7: iş') => ({
    sha, html_url: `https://github.com/${DEPO}/commit/${sha}`, author: { login: 'ornek-gelistirici' }, committer: null,
    commit: { message, author: { name: 'Örnek', email: 'gelistirici@example.org' }, committer: { name: 'Örnek', date: gunOnce(1) } },
});
const issue = (number: number, gun = 1, ek = {}) => ({ number, title: `İş ${number}`, state: 'open', labels: [], user: kisi, updated_at: gunOnce(gun), ...ek });
const pr = (number: number, gun = 1, ek = {}) => ({
    number, title: `PR ${number}`, state: 'open', user: kisi, updated_at: gunOnce(gun), body: null,
    head: { ref: `claude/grv-${number}`, sha: `bas${number}`, repo: { full_name: DEPO } }, ...ek,
});

type Veri = Record<string, unknown[] | GithubHatasi>;
/** Yol öneki → kayıtlar; sayfalama ve `since` gerçek API gibi uygulanır. */
const sahteApi = (veri: Veri, depoBilgisi: Record<string, unknown> = {}) => {
    const istekler: string[] = [];
    const api: GithubIstemcisi = {
        oku: async (depo, yol) => {
            istekler.push(yol);
            const hata = veri[`${depo}${yol}`] ?? veri[yol];
            if (hata instanceof GithubHatasi) throw hata;
            if (yol === '') return { id: 77, full_name: depo, default_branch: 'main', ...depoBilgisi };
            const [ad, sorgu] = yol.split('?');
            const p = new URLSearchParams(sorgu);
            const liste = veri[ad] ?? [];
            if (liste instanceof GithubHatasi) throw liste;
            const [boy, sayfa] = [Number(p.get('per_page')), Number(p.get('page') ?? 1)];
            const parca = liste.slice((sayfa - 1) * boy, sayfa * boy);
            return ad.endsWith('/check-runs') ? { total_count: liste.length, check_runs: parca } : parca;
        },
        dosyaOku: async () => ({ durum: 'yok' }),
    };
    return { api, istekler };
};

const kaynak = (ek: Partial<EsitlemeKaynagi> = {}): EsitlemeKaynagi => ({
    id: 'k1', workspace_id: 'w1', project_id: 'p1', config: {}, profil: PROFIL, profil_surumu: 3, last_synced_at: null, durum: null, sira: 0, ...ek,
});

const sahteDepo = (kaynaklar: EsitlemeKaynagi[]) => {
    const kayitlar: InboxKaydi[] = [];
    const durumlar: EsitlemeDurumu[] = [];
    const bitenler: { id: string; son: string | null; sorun: string | null }[] = [];
    const kalanlar: string[][] = [];
    const depo: EsitlemeDeposu = {
        kaynaklar: async () => kaynaklar,
        inboxaYaz: async yeni => {
            const once = kayitlar.length;
            for (const k of yeni) if (!kayitlar.some(v => v.source_id === k.source_id && v.dedupe_key === k.dedupe_key)) kayitlar.push(k);
            return kayitlar.length - once;
        },
        durumYaz: async (_k, durum) => { durumlar.push(structuredClone(durum)); return true; },
        bitir: async (k, son, sorun) => { bitenler.push({ id: k.id, son, sorun }); },
        dosyalariKapat: async (_p, liste) => { kalanlar.push(liste); },
    };
    return { depo, kayitlar, durumlar, bitenler, kalanlar, turler: () => kayitlar.map(k => k.kind) };
};
const saat = { son: SIMDI + 1000, simdi: () => SIMDI };

afterEach(() => vi.restoreAllMocks());

describe('eşitleme', () => {
    it('issue, PR, commit, review, kontrol ve dosyaları webhook biçiminde, PR commit\'leri önce olacak sırayla yazar', async () => {
        const { api, istekler } = sahteApi({
            '/issues': [issue(1), issue(12, 1, { pull_request: { url: 'x' } })],
            '/pulls': [pr(12)],
            '/pulls/12/commits': [commit('c1', 'GRV-12: iş\n\nClaude-Session: https://claude.ai/code/session_a')],
            '/pulls/12/reviews': [{ id: 5, state: 'APPROVED', user: { login: 'ornek-inceleyici', type: 'User' }, submitted_at: gunOnce(1), body: 'gizli' }],
            '/commits/bas12/check-runs': [{ id: 9, name: 'test', status: 'completed', conclusion: 'success', head_sha: 'bas12', pull_requests: [] }],
            '/commits': [commit('m1')],
        });
        const s = sahteDepo([kaynak()]);
        expect(await esitle(api, s.depo, saat)).toEqual({ kaynak: 1, hata: 0 });
        expect(s.turler()).toEqual(['issues.sync', 'pull_request.sync', 'commits.sync', 'pull_request_review.sync', 'check_run.sync', 'commits.sync', 'files.sync']);
        expect(s.kayitlar.every(k => k.workspace_id === 'w1' && k.source_id === 'k1')).toBe(true);
        expect(JSON.stringify(s.kayitlar)).not.toMatch(/gizli|@example\.org/); // webhook'la aynı kırpma
        expect(istekler.find(yol => yol.startsWith('/issues'))).toContain(`since=${encodeURIComponent(gunOnce(GECMIS_GUN))}`);
        expect(s.bitenler).toEqual([{ id: 'k1', son: new Date(SIMDI).toISOString(), sorun: null }]);
        expect(s.kalanlar).toEqual([[`${DEPO}:docs/PANO.md`]]);

        const profil = profilDogrula(PROFIL);
        if ('hatalar' in profil) throw new Error('profil');
        const g = s.kayitlar.map(k => githubNormallestir(k.kind, k.payload, profil.profil));
        expect(g[0].isler).toMatchObject([{ key: '#1', zaman: gunOnce(1) }]);
        expect(g[1].ciktilar).toMatchObject([{ kind: 'pull_request', externalId: `${DEPO}#12`, status: 'open' }]);
        expect(g[2].ciktilar).toMatchObject([
            { kind: 'commit', externalId: 'c1', ad: 'GRV-12: iş', dal: `${DEPO}:claude/grv-12`, zaman: gunOnce(1), yapan: { login: 'ornek-gelistirici' } },
            { kind: 'session_link', externalId: 'https://claude.ai/code/session_a', baglar: ['c1'] },
        ]);
        expect(g[3].reviewlar).toMatchObject([{ externalId: '5', decision: 'approved', pullRequest: `${DEPO}#12` }]);
        expect(g[4].ciktilar).toMatchObject([{ kind: 'check', externalId: 'check_run:9', status: 'success', sha: 'bas12' }]);
        expect(g[5].ciktilar).toMatchObject([{ externalId: 'm1', dal: `${DEPO}:main` }]);
        expect(g[6].okunacakDosyalar).toEqual([{ repo: DEPO, path: 'docs/PANO.md', sha: 'm1' }]);
    });

    it('değişmeyen kayıt ikinci eşitlemede yazılmaz; değişen issue, review ve profil sürümü yazılır', async () => {
        const veri: Veri = { '/issues': [issue(1)], '/pulls': [pr(12)], '/pulls/12/reviews': [{ id: 5, state: 'APPROVED' }], '/commits': [commit('m1')] };
        const kaynaklar = [kaynak()];
        const s = sahteDepo(kaynaklar);
        await esitle(sahteApi(veri).api, s.depo, saat);
        const ilk = s.kayitlar.length;
        await esitle(sahteApi(veri).api, s.depo, saat);
        expect(s.kayitlar).toHaveLength(ilk);
        veri['/issues'] = [issue(1, 0.5)];
        veri['/pulls/12/reviews'] = [{ id: 5, state: 'DISMISSED' }];
        kaynaklar[0].profil_surumu = 4;
        await esitle(sahteApi(veri).api, s.depo, saat);
        expect(s.turler().slice(ilk)).toEqual(['issues.sync', 'pull_request_review.sync', 'files.sync']);
    });

    it('gece eşitlemesi son eşitlemeden bir gün öncesinden başlar; eski PR\'da durur', async () => {
        const { api, istekler } = sahteApi({ '/pulls': [...Array.from({ length: 19 }, (_, i) => pr(i + 100)), pr(1, 5), ...Array.from({ length: 20 }, (_, i) => pr(i + 200, 6))] });
        const s = sahteDepo([kaynak({ last_synced_at: gunOnce(2) })]);
        await esitle(api, s.depo, saat);
        expect(istekler.find(yol => yol.startsWith('/issues'))).toContain(encodeURIComponent(gunOnce(3)));
        expect(s.turler().filter(tur => tur === 'pull_request.sync')).toHaveLength(19);
        expect(istekler.filter(yol => yol.startsWith('/pulls?'))).toHaveLength(1);
    });

    it('geçmiş süresi kaynağın ayarından okunur; geçersiz ayar yok sayılır', async () => {
        for (const [historyDays, beklenen] of [[7, 7], [0, GECMIS_GUN], ['7', GECMIS_GUN], [99_999, GECMIS_GUN]] as const) {
            const { api, istekler } = sahteApi({});
            await esitle(api, sahteDepo([kaynak({ config: { historyDays } })]).depo, saat);
            expect(istekler.find(yol => yol.startsWith('/issues'))).toContain(encodeURIComponent(gunOnce(beklenen)));
        }
    });

    it('sayfalar bitene dek okur; 100\'den uzun commit listesi parçalara bölünür', async () => {
        const { api } = sahteApi({
            '/issues': Array.from({ length: 230 }, (_, i) => issue(i + 1)), '/pulls': [pr(12)],
            '/pulls/12/commits': Array.from({ length: 120 }, (_, i) => commit(`c${i}`)), '/commits': Array.from({ length: 101 }, (_, i) => commit(`m${i}`)),
        });
        const s = sahteDepo([kaynak()]);
        await esitle(api, s.depo, saat);
        expect(s.turler().filter(tur => tur === 'issues.sync')).toHaveLength(230);
        const boylar = s.kayitlar.filter(k => k.kind === 'commits.sync').map(k => (k.payload.commits as unknown[]).length);
        expect(boylar).toEqual([100, 20, 100, 1]);
    });

    it('süre dolunca durur, kaldığı yerden sürer', async () => {
        const veri: Veri = { '/issues': Array.from({ length: 150 }, (_, i) => issue(i + 1)), '/commits': [commit('m1')] };
        const k = kaynak();
        const s = sahteDepo([k]);
        let turlar = 0;
        while (!s.bitenler.length && turlar++ < 20) {
            let adim = 0; // her çağrıda tek sayfa
            await esitle(sahteApi(veri).api, s.depo, { son: SIMDI + 3, simdi: () => SIMDI + adim++ });
            k.durum = structuredClone(s.durumlar.at(-1)!);
        }
        expect(turlar).toBeGreaterThan(2);
        expect(s.durumlar[0]).toMatchObject({ asama: 'issues', sayfa: 2 });
        expect(s.turler().filter(tur => tur === 'issues.sync')).toHaveLength(150);
        expect(s.turler().at(-1)).toBe('files.sync');
        expect(new Set(s.durumlar.map(d => d.basladi)).size).toBe(1);
    });

    it('bu arada profil değiştiyse (sıra farklı) durur, bitti saymaz', async () => {
        const s = sahteDepo([kaynak()]);
        s.depo.durumYaz = async () => false;
        await esitle(sahteApi({ '/issues': [issue(1)] }).api, s.depo, saat);
        expect(s.turler()).toEqual(['issues.sync']);
        expect(s.bitenler).toEqual([]);
        expect(s.kalanlar).toEqual([]);
    });

    it('istek sınırında bekleme zamanını yazar ve o ana dek denemez', async () => {
        const k = kaynak();
        const s = sahteDepo([k]);
        await esitle(sahteApi({ '/pulls': new GithubHatasi('sinir', 'dolu', SIMDI + 600_000) }).api, s.depo, saat);
        k.durum = s.durumlar.at(-1)!;
        expect(k.durum).toMatchObject({ asama: 'pulls', sayfa: 1, bekle: new Date(SIMDI + 600_000).toISOString() });
        const { api, istekler } = sahteApi({});
        await esitle(api, s.depo, saat);
        expect(istekler).toEqual([]);
        await esitle(api, s.depo, { son: SIMDI + 700_000, simdi: () => SIMDI + 600_001 });
        expect(s.bitenler).toHaveLength(1);
        expect(s.durumlar.at(-1)!.bekle).toBeNull();
    });

    it('geçici hata artan aralıkla denenir, beşincisinde depo atlanır; son eşitleme ilerlemez', async () => {
        const profil = { ...PROFIL, boards: undefined, repos: [DEPO, 'ornek-kurum/ikinci'] };
        const k = kaynak({ profil });
        const s = sahteDepo([k]);
        const bekler: number[] = [];
        const { api } = sahteApi({ [`${DEPO}`]: new GithubHatasi('gecici', 'GitHub 502 döndü.') });
        for (let i = 0; i < 5; i++) {
            k.durum = s.durumlar.at(-1) ?? null;
            if (k.durum) k.durum.bekle = null;
            await esitle(api, s.depo, saat);
            const { bekle } = s.durumlar.at(-1)!;
            if (bekle) bekler.push((Date.parse(bekle) - SIMDI) / 60_000);
        }
        expect(s.durumlar.slice(0, 4).map(d => d.hata)).toEqual([1, 2, 3, 4]);
        expect(bekler).toEqual([2, 4, 8, 16]);
        expect(s.bitenler).toEqual([{ id: 'k1', son: null, sorun: `${DEPO}: GitHub 502 döndü.` }]);
    });

    it('erişilemeyen depo ötekini durdurmaz; adı değişen depo bildirilir', async () => {
        const profil = { ...PROFIL, boards: undefined, repos: ['ornek-kurum/kapali', DEPO] };
        const s = sahteDepo([kaynak({ profil })]);
        await esitle(sahteApi({ 'ornek-kurum/kapali': new GithubHatasi('erisim', 'kurulu değil.'), '/issues': [issue(1)] }).api, s.depo, saat);
        expect(s.turler()).toContain('issues.sync');
        expect(s.bitenler).toEqual([{ id: 'k1', son: null, sorun: 'ornek-kurum/kapali: kurulu değil.' }]);
        const t = sahteDepo([kaynak()]);
        await esitle(sahteApi({}, { full_name: 'ornek-kurum/yeni-ad' }).api, t.depo, saat);
        expect(t.bitenler[0].sorun).toContain('adı değişmiş');
        expect(t.kayitlar).toEqual([]);
    });

    it('araya giren başarılı sayfa hata sayacını sıfırlar; yarıda atlanan depodan sonra öteki baştan okunur', async () => {
        const durum: EsitlemeDurumu = { basladi: gunOnce(0), itibaren: gunOnce(90), depo: 0, asama: 'issues', sayfa: 1, hata: 4, bekle: null, sorunlar: [] };
        const s = sahteDepo([kaynak({ durum })]);
        await esitle(sahteApi({ '/pulls': new GithubHatasi('gecici', 'x') }).api, s.depo, saat);
        expect(s.durumlar.at(-1)).toMatchObject({ asama: 'pulls', hata: 1 });
        const t = sahteDepo([kaynak({ profil: { ...PROFIL, boards: undefined, repos: ['ornek-kurum/a', 'ornek-kurum/b'] } })]);
        const { api, istekler } = sahteApi({ '/pulls': new GithubHatasi('erisim', 'x') });
        await esitle(api, t.depo, saat);
        expect(istekler.filter(yol => yol.startsWith('/issues'))).toHaveLength(2);
    });

    it('fork\'u silinmiş PR\'ın commit\'i dala bağlanmaz; kısa liste tek istekle okunur', async () => {
        const s = sahteDepo([kaynak()]);
        const { api, istekler } = sahteApi({ '/pulls': [pr(12, 1, { head: { ref: 'main', sha: 'bas12', repo: null } })], '/pulls/12/commits': [commit('c1')] });
        await esitle(api, s.depo, saat);
        const profil = profilDogrula(PROFIL);
        if ('hatalar' in profil) throw new Error('profil');
        const { kind, payload } = s.kayitlar.find(k => k.kind === 'commits.sync')!;
        expect(githubNormallestir(kind, payload, profil.profil).ciktilar[0]).toMatchObject({ externalId: 'c1', dal: null });
        expect(istekler.filter(yol => yol.startsWith('/pulls/12/commits'))).toHaveLength(1);
    });

    it('boş depo ve kapalı issue\'lar hata değildir', async () => {
        const yok = new GithubHatasi('yok', 'GitHub 410 döndü.');
        const s = sahteDepo([kaynak()]);
        await esitle(sahteApi({ '/issues': yok, '/commits': yok, '/pulls': [pr(12)], '/commits/bas12/check-runs': yok }).api, s.depo, saat);
        expect(s.turler()).toEqual(['pull_request.sync']);
        expect(s.bitenler[0].sorun).toBeNull();
    });

    it('pano ve katalog tanımı yoksa dosya okutmaz', async () => {
        const s = sahteDepo([kaynak({ profil: { repos: [DEPO] } })]);
        await esitle(sahteApi({ '/commits': [commit('m1')] }).api, s.depo, saat);
        expect(s.turler()).toEqual(['commits.sync']);
        expect(s.kalanlar).toEqual([[]]);
    });

    it('sayfa sınırına ulaşan aşama sorun olarak yazılır, sonraki aşama sürer', async () => {
        const durum: EsitlemeDurumu = { basladi: gunOnce(0), itibaren: gunOnce(90), depo: 0, asama: 'issues', sayfa: 50, hata: 0, bekle: null, sorunlar: [] };
        const s = sahteDepo([kaynak({ durum })]);
        await esitle(sahteApi({ '/issues': Array.from({ length: 5200 }, (_, i) => issue(i + 1)), '/commits': [commit('m1')] }).api, s.depo, saat);
        expect(s.bitenler[0].sorun).toContain('kayıt sınırı');
        expect(s.turler()).toContain('files.sync');
    });

    it('geçersiz profil eşitlenmez; beklenmeyen hata öteki kaynağı durdurmaz', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const s = sahteDepo([kaynak({ profil: {} }), kaynak({ id: 'k2' }), kaynak({ id: 'k3' })]);
        const yaz = s.depo.durumYaz;
        s.depo.durumYaz = async (k, d) => { if (k.id === 'k2') throw new Error('bağlantı'); return yaz(k, d); };
        expect(await esitle(sahteApi({}).api, s.depo, saat)).toEqual({ kaynak: 2, hata: 1 });
        expect(s.bitenler.map(b => [b.id, b.sorun])).toEqual([['k1', 'Proje profili geçersiz.'], ['k3', null]]);
        expect(log).toHaveBeenCalledOnce();
    });
});
