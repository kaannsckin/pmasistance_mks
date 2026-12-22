/**
 * Gözlemler → veritabanı yazımı. Çıktısı `apply_observations` fonksiyonunun beklediği JSON'dur (alan adları sütun
 * adlarıdır); fonksiyon hepsini tek işlemde yazar ve kayıtları birbirine bağlar.
 */
import { isKimlikleriniBul, oturumKimligi } from './baglama.ts';
import { kisalt, type DosyaGozlemleri, type DosyaIsi } from './dosyaGozlemi.ts';
import { BOZUK_KARAKTER } from './githubAlis.ts';
import type { CiktiGozlemi, CiktiTuru, GithubGozlemleri, KararGozlemi, Yapan, YapanTuru } from './githubBagdastirici.ts';
import type { ProjectProfile, Runtime } from './profil.ts';
import { WORK_ITEM_STATES, workItemMachine, type TransitionKind, type WorkItemState } from './states.ts';

interface Eden {
    actor: string | null;
    actor_type: YapanTuru | null;
}

export interface IsYazimi extends Eden {
    /** `github` ya da `file`; aynı iş birden fazla kaynakta olabilir. */
    origin: 'github' | 'file';
    /** Dosyada `sahip/ad:yol`, GitHub'da boş. */
    ref: string;
    key: string;
    title: string;
    state: WorkItemState | null;
    source_state: string | null;
    labels: string[];
    milestone: string | null;
    url: string | null;
    occurred_at: string | null;
}

export interface CiktiYazimi {
    kind: CiktiTuru;
    external_id: string;
    title: string | null;
    url: string | null;
    sha: string | null;
    status: string | null;
    author: string | null;
    author_type: YapanTuru | null;
    author_runtime: Runtime | null;
    co_authors: string[];
    occurred_at: string | null;
    branch: string | null;
    candidate_keys: string[];
    related: string[];
    session_ref: string | null;
}

export interface OkunanDosya {
    repo: string;
    path: string;
    /** Dosyanın okunduğu push'un geliş zamanı. */
    zaman: string;
    yapan: Yapan | null;
    gozlem: DosyaGozlemleri<DosyaIsi, unknown>;
}

export interface Yazim {
    work_items: IsYazimi[];
    events: (Eden & { key: string; kind: string; from_value: string | null; to_value: string | null; occurred_at: string | null })[];
    artifacts: CiktiYazimi[];
    reviews: {
        pull_request: string; external_id: string; reviewer: string; reviewer_type: YapanTuru;
        reviewer_runtime: Runtime | null; independent: boolean | null; decision: string; submitted_at: string | null;
    }[];
    decisions: {
        key: string; title: string; state: KararGozlemi['state']; requested_by: string | null; requested_at: string | null;
        decided_by: string | null; decided_at: string | null; url: string | null; occurred_at: string | null;
    }[];
    files: { ref: string; occurred_at: string; complete: boolean; keys: string[] }[];
    /** Durum makinesinin sınıfları (önceki → yeni); veritabanında ikinci bir kopya tutulmaz. */
    transitions: Record<string, Record<string, TransitionKind>>;
}

const GECISLER: Yazim['transitions'] = Object.fromEntries(WORK_ITEM_STATES.map(once =>
    [once, Object.fromEntries(WORK_ITEM_STATES.map(sonra => [sonra, workItemMachine.classify(once, sonra)]))]));

const kis = (metin: string | null, en: number): string | null => (metin === null ? null : kisalt(metin, en));
const adres = (url: string | null): string | null => (url !== null && url.length <= 2000 && /^https?:\/\//i.test(url) ? url : null);
const eden = (yapan: Yapan | null): Eden => ({ actor: kis(yapan?.login ?? null, 200), actor_type: yapan?.tur ?? null });
const birlesim = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])];

export const dosyaKimligi = (dosya: { repo: string; path: string }): string => `${dosya.repo.toLowerCase()}:${dosya.path}`;

const EN_UZUN_DIS_KIMLIK = 300;

const ciktiYaz = (c: CiktiGozlemi, profil: ProjectProfile, depo: string): CiktiYazimi => ({
    kind: c.kind, external_id: c.externalId, title: kis(c.ad, 500),
    url: adres(c.url) ?? (c.kind === 'session_link' ? adres(c.externalId) : null),
    sha: c.sha !== null && /^[0-9a-f]{7,64}$/.test(c.sha) ? c.sha : null, status: kis(c.status, 50),
    author: kis(c.yapan?.login ?? null, 200), author_type: c.yapan?.tur ?? null, author_runtime: c.yapan?.runtime ?? null,
    co_authors: c.ortakYazarlar.slice(0, 20).map(ad => kisalt(ad, 200)),
    // Push'un zamanı son commit'inkidir (eski olabilir); dalın son durumunu geliş sırası belirler.
    occurred_at: c.kind === 'branch' ? null : c.zaman, branch: c.dal,
    candidate_keys: isKimlikleriniBul(c.aramaMetinleri, profil, depo), related: c.baglar,
    session_ref: c.kind === 'session_link' ? kisalt(oturumKimligi(c.externalId), 200) : null,
});

/** Aynı çıktı bir olayda birden fazla kez geçebilir (iki commit'te aynı oturum): bağları birleşir. */
const ciktilariBirlestir = (ciktilar: readonly CiktiYazimi[]): CiktiYazimi[] => {
    const tekil = new Map<string, CiktiYazimi>();
    for (const c of ciktilar) {
        if (!c.external_id || c.external_id.length > EN_UZUN_DIS_KIMLIK) continue;
        const kimlik = `${c.kind} ${c.external_id}`;
        const once = tekil.get(kimlik);
        tekil.set(kimlik, !once ? c : {
            ...once, author_runtime: once.author_runtime ?? c.author_runtime,
            candidate_keys: birlesim(once.candidate_keys, c.candidate_keys), related: birlesim(once.related, c.related),
        });
    }
    return [...tekil.values()];
};

const veritabaniMetni = <T>(deger: T): T =>
    JSON.parse(JSON.stringify(deger, (_, v: unknown) => (typeof v === 'string' ? v.replace(BOZUK_KARAKTER, '') : v))) as T;

/** `depo`, olayın geldiği depodur (`sahip/ad`). Boş zamanlar veritabanında olayın geliş zamanıyla dolar. */
export const yazimHazirla = (
    g: GithubGozlemleri, dosyalar: readonly OkunanDosya[], profil: ProjectProfile, depo: string,
): Yazim => veritabaniMetni({
    work_items: [
        ...g.isler.map((is): IsYazimi => ({
            origin: 'github', ref: '', key: is.key, title: kisalt(is.title, 500), state: is.state, source_state: kis(is.sourceState, 100),
            labels: is.labels, milestone: kis(is.milestone, 200), url: adres(is.url), occurred_at: is.zaman,
            ...eden(g.isOlaylari.find(o => o.key === is.key)?.yapan ?? null),
        })),
        ...dosyalar.flatMap(d => d.gozlem.isler.map((is): IsYazimi => ({
            origin: 'file', ref: dosyaKimligi(d), key: is.key, title: is.title, state: is.state, source_state: is.sourceState,
            labels: [], milestone: null, url: is.url, occurred_at: d.zaman, ...eden(d.yapan),
        }))),
    ],
    events: g.isOlaylari.map(o => ({
        key: o.key, kind: o.kind, from_value: kis(o.from, 500), to_value: kis(o.to, 500), occurred_at: o.zaman, ...eden(o.yapan),
    })),
    artifacts: ciktilariBirlestir(g.ciktilar.map(c => ciktiYaz(c, profil, depo))),
    reviews: g.reviewlar.map(r => ({
        pull_request: r.pullRequest, external_id: r.externalId, reviewer: kisalt(r.reviewer.login, 200), reviewer_type: r.reviewer.tur,
        reviewer_runtime: r.reviewer.runtime, independent: r.independent, decision: r.decision, submitted_at: r.submittedAt,
    })),
    decisions: g.kararlar.map(k => ({
        key: k.key, title: kisalt(k.title, 500), state: k.state, requested_by: kis(k.requestedBy, 200), requested_at: k.requestedAt,
        decided_by: kis(k.decidedBy, 200), decided_at: k.decidedAt, url: adres(k.url), occurred_at: k.zaman,
    })),
    files: dosyalar.map(d => ({ ref: dosyaKimligi(d), occurred_at: d.zaman, complete: d.gozlem.tamOkundu, keys: d.gozlem.gorulenler })),
    transitions: GECISLER,
});
