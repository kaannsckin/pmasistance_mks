/**
 * GitHub webhook alışı (`ingest-github`): imza doğrulama, tekilleştirme anahtarı, izinli alan listesiyle kırpma ve
 * inbox'a yazma. Tasarım: docs/AJAN_PANELI.md › Mimari, Güvenlik.
 *
 * Saf çekirdektir: veritabanı `AlisDeposu` ile dışarıdan verilir (Edge Function'da supabase-js, testte sahte depo).
 * Yük inbox'a yalnız kırpılmış hâliyle girer: listede olmayan alan (e-posta, avatar, izinler…) hiç saklanmaz. Olay
 * burada normalleştirilmez; inbox'taki kayıt bağdaştırıcıyla ayrıca işlenir (AP-1.5), böylece büyük yükler isteğin
 * CPU süresini aşmaz ve profil değişince yeniden işlenebilir.
 */
import { GITHUB_OLAY_IZNI, type GithubOlayi } from './githubUygulamasi.ts';

// ── Kırpma ──────────────────────────────────────────────────────────────────

/**
 * Kırpma şeması. Sayı: yaprak alan; metin en çok o kadar karakter tutulur, sayı, mantıksal ve null aynen kalır,
 * nesne ve dizi atılır. Nesne: yalnız yazılı alanlar. Tek öğeli dizi: her öğe o şemayla (en çok `EN_COK_OGE`).
 */
export type Sema = number | { readonly [alan: string]: Sema } | readonly [Sema];

export const EN_COK_OGE = 100;
const K = 200; // kısa metin: ad, durum, zaman, sha
const A = 2000; // adres, başlık, dosya yolu
const G = 20000; // gövde ve commit mesajı (oturum bağlantısı ve trailer'lar sonda olabilir)

const kullanici = { login: K, type: K } as const;
const etiket = { name: K } as const;
const prSayisi = [{ number: K }] as const;
const kilometreTasi = { number: K, title: A } as const;

const ortak = {
    action: K,
    repository: { id: K, full_name: K, default_branch: K },
    sender: kullanici,
    installation: { id: K },
} as const;

const issue = {
    number: K, title: A, state: K, state_reason: K, labels: [etiket], user: kullanici, assignees: [kullanici],
    milestone: kilometreTasi, html_url: A, created_at: K, updated_at: K, closed_at: K,
    // issue_comment'te varlığı yorumun bir PR'a ait olduğunu söyler
    pull_request: { url: A, merged_at: K },
} as const;

const pullRequest = {
    number: K, title: A, state: K, draft: K, merged: K, merged_at: K, merge_commit_sha: K, body: G, user: kullanici,
    labels: [etiket], assignees: [kullanici], requested_reviewers: [kullanici], milestone: kilometreTasi,
    head: { ref: A, sha: K, repo: { full_name: K } }, base: { ref: A, sha: K }, html_url: A, created_at: K,
    updated_at: K, closed_at: K,
} as const;

const commit = {
    id: K, message: G, timestamp: K, url: A, author: { name: K, username: K }, committer: { name: K, username: K },
    added: [A], modified: [A], removed: [A],
} as const;

/** Olay başına izinli alanlar (ortak alanlara ek). */
export const GITHUB_KIRPMA: Readonly<Record<GithubOlayi, Sema>> = {
    issues: { ...ortak, issue, label: etiket, assignee: kullanici, changes: { title: { from: A } } },
    issue_comment: {
        ...ortak, issue,
        comment: { id: K, body: G, user: kullanici, html_url: A, created_at: K, updated_at: K },
    },
    label: { ...ortak, label: etiket, changes: { name: { from: K } } },
    pull_request: {
        ...ortak, number: K, pull_request: pullRequest, label: etiket, requested_reviewer: kullanici, before: K, after: K,
    },
    pull_request_review: {
        ...ortak, pull_request: pullRequest,
        review: { id: K, state: K, user: kullanici, commit_id: K, submitted_at: K, html_url: A, author_association: K },
    },
    push: {
        ...ortak, ref: A, before: K, after: K, created: K, deleted: K, forced: K, compare: A, pusher: { name: K },
        commits: [commit], head_commit: commit,
    },
    check_suite: {
        ...ortak,
        check_suite: {
            id: K, status: K, conclusion: K, head_branch: A, head_sha: K, before: K, after: K, app: { slug: K },
            pull_requests: prSayisi, created_at: K, updated_at: K,
        },
    },
    check_run: {
        ...ortak,
        check_run: {
            id: K, name: A, status: K, conclusion: K, head_sha: K, started_at: K, completed_at: K, html_url: A,
            app: { slug: K }, check_suite: { id: K, head_branch: A }, pull_requests: prSayisi,
        },
    },
    workflow_run: {
        ...ortak,
        workflow_run: {
            id: K, name: A, status: K, conclusion: K, event: K, head_branch: A, head_sha: K, run_attempt: K,
            run_number: K, workflow_id: K, html_url: A, created_at: K, updated_at: K, run_started_at: K,
            pull_requests: prSayisi, actor: kullanici, triggering_actor: kullanici,
        },
        workflow: { id: K, name: A, path: A },
    },
    create: { ...ortak, ref: A, ref_type: K },
    delete: { ...ortak, ref: A, ref_type: K },
};

/**
 * Eşitlemenin inbox'a yazdığı kayıtlar (`<olay>.sync`, esitleme.ts): webhook'larla aynı izinli alanlar. `commits` (bir
 * dalın commit'leri) ve `files` (varsayılan dalın son commit'i; pano ve kataloglar oradan okunur) webhook'ta yoktur.
 */
export const GITHUB_ESITLEME_KIRPMA = {
    issues: GITHUB_KIRPMA.issues,
    pull_request: GITHUB_KIRPMA.pull_request,
    pull_request_review: GITHUB_KIRPMA.pull_request_review,
    check_run: GITHUB_KIRPMA.check_run,
    commits: { ...ortak, branch: { repo: K, ref: A }, commits: [commit] },
    files: { ...ortak, after: K },
} as const satisfies Record<string, Sema>;
export type EsitlemeOlayi = keyof typeof GITHUB_ESITLEME_KIRPMA;

/** PostgreSQL jsonb'sinin kabul etmediği karakterler: NUL ve yarım kalmış emoji çifti. */
export const BOZUK_KARAKTER = /\0|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

const duzNesne = (deger: unknown): deger is Record<string, unknown> =>
    typeof deger === 'object' && deger !== null && !Array.isArray(deger);

/** Değeri şemaya göre kırpar; şemaya uymayan değer `undefined` olur ve üst nesneye yazılmaz. */
export const kirp = (deger: unknown, sema: Sema): unknown => {
    if (typeof sema === 'number') {
        // Kesme bir emojiyi ortadan bölebilir; bozuk tek karakter bütün olayı düşürürdü.
        if (typeof deger === 'string') return deger.slice(0, sema).replace(BOZUK_KARAKTER, '');
        if (typeof deger === 'number' || typeof deger === 'boolean' || deger === null) return deger;
        return undefined;
    }
    if (Array.isArray(sema)) {
        if (!Array.isArray(deger)) return deger === null ? null : undefined;
        return deger.slice(0, EN_COK_OGE).map(oge => kirp(oge, sema[0])).filter(oge => oge !== undefined);
    }
    if (deger === null) return null;
    if (!duzNesne(deger)) return undefined;
    const sonuc: Record<string, unknown> = {};
    for (const [alan, altSema] of Object.entries(sema as Record<string, Sema>)) {
        if (!Object.hasOwn(deger, alan)) continue;
        const kirpilmis = kirp(deger[alan], altSema);
        if (kirpilmis !== undefined) sonuc[alan] = kirpilmis;
    }
    return sonuc;
};

// ── İmza ────────────────────────────────────────────────────────────────────

const IMZA = /^sha256=([0-9a-f]{64})$/i;

/**
 * `X-Hub-Signature-256` başlığını ham gövdenin HMAC-SHA256'sıyla doğrular. Karşılaştırmayı WebCrypto'nun `verify`'ı
 * yapar (sabit zamanlı).
 */
export const githubImzasiGecerli = async (govde: ArrayBuffer, baslik: string | null, gizli: string): Promise<boolean> => {
    const eslesme = baslik ? IMZA.exec(baslik.trim()) : null;
    if (!eslesme || !gizli) return false;
    const imza = new Uint8Array(32);
    for (let i = 0; i < 32; i++) imza[i] = Number.parseInt(eslesme[1].slice(i * 2, i * 2 + 2), 16);
    const anahtar = await crypto.subtle.importKey(
        'raw', new TextEncoder().encode(gizli), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'],
    );
    return crypto.subtle.verify('HMAC', anahtar, imza, govde);
};

// ── Depo eşleme ─────────────────────────────────────────────────────────────

/** Proje profili bu depoyu izliyor mu (`repos`, büyük-küçük harf duyarsız). */
export const profilDepoyuIzliyor = (profil: unknown, depo: string): boolean => {
    const depolar = duzNesne(profil) ? profil.repos : undefined;
    const aranan = depo.toLowerCase();
    return Array.isArray(depolar) && depolar.some(oge => typeof oge === 'string' && oge.toLowerCase() === aranan);
};

// ── İstek ───────────────────────────────────────────────────────────────────

export interface GithubKaynagi {
    id: string;
    workspace_id: string;
}

export interface InboxKaydi {
    workspace_id: string;
    source_id: string;
    kind: string;
    dedupe_key: string;
    payload: Record<string, unknown>;
}

export interface AlisDeposu {
    /** Depoyu izleyen etkin GitHub kaynakları. */
    kaynaklariBul(depo: string): Promise<GithubKaynagi[]>;
    /** Kayıtları yazar; aynı kaynak ve teslim kimliği yeniden gelirse yok sayar. Yeni yazılan kayıt sayısını döner. */
    inboxaYaz(kayitlar: InboxKaydi[]): Promise<number>;
}

export interface AlisOrtami {
    /** `GITHUB_WEBHOOK_SECRET`; yoksa istek işlenmez. */
    gizli: string | undefined;
    depo: AlisDeposu;
    enBuyukGovde?: number;
}

/** GitHub'ın en büyük webhook yükü 25 MB'dir; alış daha büyüğünü işlemeden reddeder. */
export const EN_BUYUK_GOVDE = 25 * 1024 * 1024;

const TESLIM = /^[A-Za-z0-9-]{1,100}$/;
const EYLEM = /^[a-z][a-z0-9_]{0,49}$/;

const yanit = (status: number, govde: Record<string, unknown>): Response =>
    new Response(JSON.stringify(govde), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });

const olayMi = (olay: string): olay is GithubOlayi => Object.hasOwn(GITHUB_OLAY_IZNI, olay);

/**
 * Webhook isteğini işler. Yanıtlar: 405 yanlış yöntem, 500 gizli değer tanımsız ya da veritabanı hatası, 413 çok
 * büyük gövde, 401 imza yok ya da yanlış, 400 başlık ya da gövde bozuk, 200 `ping`, 202 alındı ya da yok sayıldı
 * (abone olunmayan olay, depo bilgisi olmayan olay, depoyu izleyen kaynak yok).
 */
export const githubAlisIsle = async (istek: Request, ortam: AlisOrtami): Promise<Response> => {
    if (istek.method !== 'POST') return yanit(405, { hata: 'Yalnız POST desteklenir.' });
    if (!ortam.gizli) return yanit(500, { hata: 'GITHUB_WEBHOOK_SECRET tanımlı değil.' });

    const sinir = ortam.enBuyukGovde ?? EN_BUYUK_GOVDE;
    if (Number(istek.headers.get('content-length') ?? 0) > sinir) return yanit(413, { hata: 'Gövde çok büyük.' });
    const govde = await istek.arrayBuffer();
    if (govde.byteLength > sinir) return yanit(413, { hata: 'Gövde çok büyük.' });

    // İmza her şeyden önce: imzasız istek hakkında başka bilgi verilmez.
    if (!(await githubImzasiGecerli(govde, istek.headers.get('x-hub-signature-256'), ortam.gizli))) {
        return yanit(401, { hata: 'İmza geçersiz.' });
    }

    const olay = istek.headers.get('x-github-event') ?? '';
    const teslim = istek.headers.get('x-github-delivery') ?? '';
    if (!olay || !TESLIM.test(teslim)) return yanit(400, { hata: 'X-GitHub-Event ya da X-GitHub-Delivery eksik.' });
    if (olay === 'ping') return yanit(200, { durum: 'ping' });
    if (!olayMi(olay)) return yanit(202, { durum: 'yok sayıldı', neden: 'abone olunmayan olay' });

    let yuk: unknown;
    try {
        yuk = JSON.parse(new TextDecoder().decode(govde));
    } catch {
        return yanit(400, { hata: 'Gövde JSON değil.' });
    }
    if (!duzNesne(yuk)) return yanit(400, { hata: 'Gövde JSON değil.' });

    const depo = duzNesne(yuk.repository) && typeof yuk.repository.full_name === 'string' ? yuk.repository.full_name : null;
    if (!depo) return yanit(202, { durum: 'yok sayıldı', neden: 'depo bilgisi yok' });

    const eylem = typeof yuk.action === 'string' && EYLEM.test(yuk.action) ? yuk.action : null;
    const tur = eylem ? `${olay}.${eylem}` : olay;
    const payload = kirp(yuk, GITHUB_KIRPMA[olay]) as Record<string, unknown>;

    try {
        const kaynaklar = await ortam.depo.kaynaklariBul(depo);
        if (!kaynaklar.length) return yanit(202, { durum: 'yok sayıldı', neden: 'depoyu izleyen kaynak yok' });
        const yeni = await ortam.depo.inboxaYaz(kaynaklar.map(kaynak => ({
            workspace_id: kaynak.workspace_id, source_id: kaynak.id, kind: tur, dedupe_key: teslim, payload,
        })));
        return yanit(202, { durum: 'alındı', tur, yeni, tekrar: kaynaklar.length - yeni });
    } catch (hata) {
        // Ayrıntı yalnız fonksiyon günlüğüne; GitHub teslimi başarısız görür ve yeniden gönderilebilir.
        console.error('ingest-github:', hata instanceof Error ? hata.message : hata);
        return yanit(500, { hata: 'Kayıt yazılamadı.' });
    }
};
