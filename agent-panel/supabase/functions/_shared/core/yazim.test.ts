import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GITHUB_KIRPMA, kirp } from './githubAlis.ts';
import { githubNormallestir } from './githubBagdastirici.ts';
import type { GithubOlayi } from './githubUygulamasi.ts';
import { markdownNormallestir } from './markdownBagdastirici.ts';
import type { ProjectProfile } from './profil.ts';
import { yazimHazirla, type OkunanDosya, type Yazim } from './yazim.ts';

const DIZIN = new URL('./fixtures/github/', import.meta.url);
const oku = (url: URL): any => JSON.parse(readFileSync(url, 'utf8'));
const DEPO = 'ornek-kurum/ornek-uygulama';
const PROFIL: ProjectProfile = {
    ...oku(new URL('./fixtures/ornek-profil.json', import.meta.url)),
    decisions: { labels: ['karar'] },
    sessionLinks: { trailers: ['Claude-Session'], prBodyPatterns: ['(https://claude\\.ai/code/session_\\w+)'] },
};
const pano = (metin: string): OkunanDosya => ({
    repo: 'Ornek-Kurum/Ornek-Uygulama', path: 'docs/PANO.md', zaman: '2026-12-05T10:00:00Z', yapan: { login: 'ornek-gelistirici', tur: 'human', runtime: null },
    gozlem: markdownNormallestir(metin, { repo: DEPO, path: 'docs/PANO.md' }, PROFIL),
});
const yaz = (tur: string, degistir: (h: any) => void = () => {}, dosyalar: OkunanDosya[] = []): Yazim => {
    const ham = oku(new URL(`${tur}.json`, DIZIN));
    degistir(ham);
    return yazimHazirla(githubNormallestir(tur, kirp(ham, GITHUB_KIRPMA[tur.split('.')[0] as GithubOlayi]), PROFIL), dosyalar, PROFIL, DEPO);
};
const PANO = '| Kimlik | İş | Durum |\n|---|---|---|\n| GRV-1 | İş | Bitti |\n| GRV-2 | | Bitti |\n';

describe('yazım', () => {
    it('alanlar apply_observations fonksiyonunun okuduğu sütunlarla birebir aynı', () => {
        const goc = 'agent-panel/supabase/migrations/';
        const sema = readdirSync(goc).sort().map(ad => readFileSync(goc + ad, 'utf8')).join('\n');
        const govde = sema.slice(sema.lastIndexOf('create or replace function public.apply_observations('));
        const sutunlar = (bolum: string): string[] => {
            const tanim = new RegExp(`jsonb_to_recordset\\(p_data -> '${bolum}'\\) as x\\(([^)]*)\\)`).exec(govde)?.[1] ?? '';
            return tanim.split(',').map(parca => parca.trim().split(' ')[0]).sort();
        };
        const yazimlar = [...readdirSync(DIZIN).filter(ad => ad.endsWith('.json')).map(ad => yaz(ad.slice(0, -5))), yaz('push', undefined, [pano(PANO)])];
        for (const bolum of ['work_items', 'events', 'artifacts', 'reviews', 'decisions', 'files'] as const) {
            const satirlar = yazimlar.flatMap(y => y[bolum] as object[]);
            expect(satirlar.length, bolum).toBeGreaterThan(0);
            for (const satir of satirlar) expect(Object.keys(satir).sort(), bolum).toEqual(sutunlar(bolum));
        }
    });

    it('PR: aday kimlikler, dal ve oturum bağlantısı', () => {
        const { artifacts } = yaz('pull_request.opened');
        expect(artifacts).toMatchObject([
            { kind: 'pull_request', external_id: `${DEPO}#12`, branch: `${DEPO}:claude/grv-7`, author_runtime: 'claude_code', session_ref: null },
            { kind: 'session_link', url: 'https://claude.ai/code/session_ornek123', related: [`${DEPO}#12`], session_ref: 'session_ornek123' },
        ]);
        expect(artifacts[0].candidate_keys.map(k => k.toUpperCase())).toEqual(['GRV-7']);
    });

    it('fork PR\'ı kendi deposunun dalını taşır; fork silinmişse dal boş', () => {
        expect(yaz('pull_request.opened', h => { h.pull_request.head.repo.full_name = 'baska/catal'; }).artifacts[0].branch).toBe('baska/catal:claude/grv-7');
        expect(yaz('pull_request.opened', h => { h.pull_request.head.repo = null; }).artifacts[0].branch).toBeNull();
    });

    it('iki commit\'te geçen oturum tek çıktı olur, bağları birleşir', () => {
        const { artifacts } = yaz('push', h => { h.commits.push({ ...h.commits[0], id: 'b'.repeat(40) }); });
        const oturumlar = artifacts.filter(a => a.kind === 'session_link');
        expect(oturumlar).toHaveLength(1);
        expect(oturumlar[0].related).toHaveLength(2);
    });

    it('dalın zamanı geliş zamanıdır, commit\'inki kendi zamanı', () => {
        const { artifacts } = yaz('push');
        expect(artifacts.find(a => a.kind === 'branch')!.occurred_at).toBeNull();
        expect(artifacts.find(a => a.kind === 'commit')!.occurred_at).toBe('2026-12-01T10:00:00Z');
    });

    it('iş olayı yapanıyla; pano işleri dosya kimliği ve push zamanıyla yazılır', () => {
        expect(yaz('issues.labeled').work_items).toMatchObject([{ origin: 'github', ref: '', key: '#7', actor: 'ornek-gelistirici', actor_type: 'human' }]);
        const y = yaz('push', undefined, [pano(PANO)]);
        const ref = `${DEPO}:docs/PANO.md`;
        expect(y.work_items).toMatchObject([{ origin: 'file', ref, key: 'GRV-1', state: 'done', occurred_at: '2026-12-05T10:00:00Z', actor: 'ornek-gelistirici' }]);
        expect(y.files).toEqual([{ ref, occurred_at: '2026-12-05T10:00:00Z', complete: true, keys: ['GRV-1', 'GRV-2'] }]);
    });

    it('durum geçiş sınıfları durum makinesinden gelir', () => {
        const { transitions } = yaz('push');
        expect(transitions.ready).toMatchObject({ ready: 'same', claimed: 'flow', done: 'invalid' });
        expect(transitions.done.ready).toBe('reopen');
    });

    it('veritabanının kabul etmediği karakter ve sınır dışı değer yazılmaz', () => {
        expect(yaz('push', undefined, [pano(PANO.replace('GRV-1 | İş', 'GRV-1 | a\0b\ud83d'))]).work_items[0].title).toBe('ab');
        const pr = yaz('pull_request.opened', h => { h.pull_request.html_url = 'javascript:alert(1)'; h.pull_request.head.sha = 'yok'; });
        expect(pr.artifacts[0]).toMatchObject({ url: null, sha: null });
        expect(yaz('create', h => { h.ref = 'x'.repeat(290); }).artifacts).toEqual([]);
    });
});
