import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GITHUB_KIRPMA, kirp } from './githubAlis.ts';
import { ajanEsle, githubNormallestir, issueAnahtari, trailerlariAyristir } from './githubBagdastirici.ts';
import type { GithubOlayi } from './githubUygulamasi.ts';
import { profilDogrula, type ProjectProfile } from './profil.ts';

const DIZIN = new URL('./fixtures/github/', import.meta.url);
const ALTIN = new URL('./fixtures/github/beklenen/', import.meta.url);
const oku = (url: URL): any => JSON.parse(readFileSync(url, 'utf8'));

// Örnek profil + bağdaştırıcının kullandığı öteki alanlar
const PROFIL: ProjectProfile = {
    ...oku(new URL('./fixtures/ornek-profil.json', import.meta.url)),
    decisions: { labels: ['karar'] },
    sessionLinks: { trailers: ['Claude-Session'], prBodyPatterns: ['(https://claude\\.ai/code/session_\\w+)'] },
    agentRules: [
        { branchPrefix: 'claude/', runtime: 'claude_code' },
        { branchPrefix: 'codex/', runtime: 'codex' },
        { botLogin: 'ornek-ajan[bot]', runtime: 'copilot' },
    ],
};

/** Gerçek akış: ham yük alışta kırpılır, inbox'tan bağdaştırıcıya gelir. */
const normallestir = (tur: string, ham: unknown, profil = PROFIL) =>
    githubNormallestir(tur, kirp(ham, GITHUB_KIRPMA[tur.split('.')[0] as GithubOlayi]), profil);

const fiksturler = readdirSync(DIZIN).filter(ad => ad.endsWith('.json')).map(ad => ad.slice(0, -5)).sort();

describe('github bağdaştırıcısı: altın çıktılar', () => {
    it('test profili geçerli ve her abone olunan olay türünün fikstürü var', () => {
        expect(profilDogrula(PROFIL).gecerli).toBe(true);
        expect(new Set(fiksturler.map(ad => ad.split('.')[0]))).toEqual(new Set(Object.keys(GITHUB_KIRPMA)));
    });

    // Altın çıktıları yeniden yazmak için: ALTIN_YAZ=1 npx vitest run <bu dosya>; farkı gözden geçirip commit edin.
    for (const tur of fiksturler) {
        it(tur, () => {
            const sonuc = normallestir(tur, oku(new URL(`${tur}.json`, DIZIN)));
            if (process.env.ALTIN_YAZ) {
                mkdirSync(ALTIN, { recursive: true });
                writeFileSync(new URL(`${tur}.json`, ALTIN), `${JSON.stringify(sonuc, null, 2)}\n`);
            }
            expect(sonuc).toEqual(oku(new URL(`${tur}.json`, ALTIN)));
            expect(normallestir(tur, oku(new URL(`${tur}.json`, DIZIN))), 'aynı girdi aynı çıktı').toEqual(sonuc);
        });
    }
});

describe('github bağdaştırıcısı: kurallar', () => {
    it('trailer yalnız son paragrafta ve her satırı trailer ise', () => {
        expect(trailerlariAyristir('Başlık\n\nGövde\n\nCo-Authored-By: A <a@example.org>\nClaude-Session: https://ornek')).toEqual([
            { ad: 'Co-Authored-By', deger: 'A <a@example.org>' }, { ad: 'Claude-Session', deger: 'https://ornek' },
        ]);
        expect(trailerlariAyristir('Başlık\n\nNot: bu bir trailer değil\nçünkü bu satır değil')).toEqual([]);
        expect(trailerlariAyristir('Claude-Session: tek paragraf başlıktır')).toEqual([]);
        expect(trailerlariAyristir('Başlık\r\n\r\nRefs: GRV-7\r\n')).toEqual([{ ad: 'Refs', deger: 'GRV-7' }]);
    });

    it('ajan kuralı: yazılı her eşleyici tutmalı, ilk tutan kazanır', () => {
        const kurallar = [
            { branchPrefix: 'claude/', trailer: 'Claude-Session', runtime: 'claude_code' as const },
            { branchPrefix: 'claude/', runtime: 'unknown' as const },
            { botLogin: 'Ornek-Ajan[bot]', runtime: 'copilot' as const },
        ];
        expect(ajanEsle(kurallar, { branch: 'claude/x', trailers: ['CLAUDE-SESSION'] })).toBe('claude_code');
        expect(ajanEsle(kurallar, { branch: 'claude/x' })).toBe('unknown');
        expect(ajanEsle(kurallar, { login: 'ornek-ajan[bot]' })).toBe('copilot');
        expect(ajanEsle(kurallar, { branch: 'main', login: 'ornek-gelistirici' })).toBeNull();
        expect(ajanEsle(undefined, { branch: 'claude/x' })).toBeNull();
    });

    it('yazar türü: ajan kuralı, bot hesabı, insan', () => {
        const pr = oku(new URL('pull_request.opened.json', DIZIN));
        expect(normallestir('pull_request.opened', pr).ciktilar[0].yapan).toEqual({ login: 'ornek-gelistirici', tur: 'agent', runtime: 'claude_code' });
        const insan = structuredClone(pr);
        insan.pull_request.head.ref = 'ozellik/x';
        expect(normallestir('pull_request.opened', insan).ciktilar[0].yapan).toEqual({ login: 'ornek-gelistirici', tur: 'human', runtime: null });
        const bot = structuredClone(insan);
        bot.pull_request.user = { login: 'dependabot[bot]', type: 'Bot' };
        expect(normallestir('pull_request.opened', bot).ciktilar[0].yapan).toEqual({ login: 'dependabot[bot]', tur: 'bot', runtime: null });
    });

    it('çok depolu profilde issue kimliği depoyu taşır', () => {
        const iki = { ...PROFIL, repos: ['ornek-kurum/ornek-uygulama', 'ornek-kurum/diger'] };
        expect(issueAnahtari(PROFIL, 'ornek-kurum/ornek-uygulama', '7')).toBe('#7');
        expect(normallestir('issues.labeled', oku(new URL('issues.labeled.json', DIZIN)), iki).isler[0].key).toBe('ornek-kurum/ornek-uygulama#7');
    });

    it('issue durumu: etiket eşlemesi, kapanış nedeni, etiketsiz düzenleme', () => {
        const ham = oku(new URL('issues.labeled.json', DIZIN));
        const durum = (degistir: (h: any) => void, tur = 'issues.edited') => {
            const kopya = structuredClone(ham);
            degistir(kopya);
            return normallestir(tur, kopya).isler[0];
        };
        expect(durum(() => {})).toMatchObject({ state: 'in_progress', sourceState: 'open' });
        expect(durum(h => { h.issue.labels = []; })).toMatchObject({ state: null });
        expect(durum(h => { h.issue.labels = []; }, 'issues.opened')).toMatchObject({ state: 'backlog' });
        expect(durum(h => { h.issue.state = 'closed'; h.issue.state_reason = 'not_planned'; })).toMatchObject({ state: 'canceled', sourceState: 'closed:not_planned' });
        expect(durum(h => { h.issue.state = 'closed'; h.issue.state_reason = null; })).toMatchObject({ state: 'done', sourceState: 'closed:completed' });
        expect(durum(h => { h.issue.labels = [{ name: 'durum:bilinmeyen' }]; })).toMatchObject({ state: null });
    });

    it('review: aynı hesap ya da aynı çalışma ortamı bağımsız değil', () => {
        const ham = oku(new URL('pull_request_review.submitted.json', DIZIN));
        const bagimsiz = (degistir: (h: any) => void) => {
            const kopya = structuredClone(ham);
            degistir(kopya);
            return normallestir('pull_request_review.submitted', kopya).reviewlar[0]?.independent;
        };
        expect(bagimsiz(() => {})).toBe(false); // aynı bot hesabı
        expect(bagimsiz(h => { h.review.user = { login: 'ornek-inceleyici', type: 'User' }; })).toBe(true);
        // Yazar codex dalında, inceleyen başka hesap ama aynı çalışma ortamı
        expect(bagimsiz(h => {
            h.pull_request.user = { login: 'ornek-gelistirici', type: 'User' };
            h.review.user = { login: 'ornek-ajan[bot]', type: 'Bot' };
        })).toBe(true);
        const ayniOrtam = { ...PROFIL, agentRules: [...PROFIL.agentRules!, { botLogin: 'ornek-codex[bot]', runtime: 'codex' as const }] };
        const kopya = structuredClone(ham);
        kopya.pull_request.user = { login: 'ornek-gelistirici', type: 'User' };
        kopya.review.user = { login: 'ornek-codex[bot]', type: 'Bot' };
        expect(normallestir('pull_request_review.submitted', kopya, ayniOrtam).reviewlar[0].independent).toBe(false);
        expect(bagimsiz(h => { delete h.pull_request.user; })).toBeNull();
        expect(bagimsiz(h => { h.review.state = 'PENDING'; })).toBeUndefined(); // bekleyen review kaydedilmez
    });

    it('varsayılan dala push değişen pano dosyasını okunacaklara ekler; başka dal eklemez', () => {
        const ham = oku(new URL('push.json', DIZIN));
        expect(normallestir('push', ham).okunacakDosyalar).toEqual([]);
        const ana = structuredClone(ham);
        ana.ref = 'refs/heads/main';
        expect(normallestir('push', ana).okunacakDosyalar).toEqual([
            { repo: 'ornek-kurum/ornek-uygulama', path: 'docs/PANO.md', sha: ham.after },
        ]);
        const silinen = structuredClone(ana);
        silinen.deleted = true;
        expect(normallestir('push', silinen).okunacakDosyalar).toEqual([]);
        expect(normallestir('push', { ...ana, ref: 'refs/tags/v1' }).ciktilar).toEqual([]);
    });

    it('dal silinmesi dal çıktısı verir; etiket silinmesi vermez', () => {
        const ham = oku(new URL('delete.json', DIZIN));
        expect(normallestir('delete', ham).ciktilar).toEqual([]);
        const dal = normallestir('delete', { ...ham, ref: 'claude/grv-8', ref_type: 'branch' }).ciktilar;
        expect(dal).toMatchObject([{ kind: 'branch', externalId: 'ornek-kurum/ornek-uygulama:claude/grv-8', status: 'deleted' }]);
    });

    it('depo bilgisi olmayan ya da bilinmeyen tür boş sonuç', () => {
        const bos = { isler: [], isOlaylari: [], ciktilar: [], reviewlar: [], kararlar: [], okunacakDosyalar: [] };
        expect(githubNormallestir('issues.opened', {}, PROFIL)).toEqual(bos);
        expect(githubNormallestir('star.created', { repository: { full_name: 'a/b' } }, PROFIL)).toEqual(bos);
        expect(githubNormallestir('issues.opened', null, PROFIL)).toEqual(bos);
    });
});
