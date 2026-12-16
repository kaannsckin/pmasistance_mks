/**
 * Ajan Paneli'nin GitHub uygulaması: izinler, olaylar ve hazır doldurulmuş kayıt bağlantısı
 * (docs/AJAN_PANELI_KURULUM.md › GitHub uygulaması).
 *
 * Uygulama yalnız okur. Kayıt, GitHub'ın URL parametreleriyle önceden doldurulan "New GitHub App" sayfasında yapılır:
 * webhook gizli değeri ve özel anahtar yalnız kaydı yapan kişinin elinden geçer (GitHub ekranı ve Supabase'in Edge
 * Function gizli değerleri), hiçbir araca ya da kayda girmez. Bağlantıdaki adresler (proje ve panel) depoya yazılmaz.
 */

/** Depo izinleri: hepsi salt okunur. */
export const GITHUB_IZINLERI = {
    metadata: 'read',
    contents: 'read',
    issues: 'read',
    pull_requests: 'read',
    checks: 'read',
    actions: 'read',
    statuses: 'read',
} as const;
export type GithubIzni = keyof typeof GITHUB_IZINLERI;

/** Abone olunan webhook olayları ve her birinin gerektirdiği izin. */
export const GITHUB_OLAY_IZNI = {
    issues: 'issues',
    issue_comment: 'issues',
    label: 'metadata',
    pull_request: 'pull_requests',
    pull_request_review: 'pull_requests',
    push: 'contents',
    check_suite: 'checks',
    check_run: 'checks',
    workflow_run: 'actions',
    create: 'contents',
    delete: 'contents',
} as const satisfies Record<string, GithubIzni>;
export type GithubOlayi = keyof typeof GITHUB_OLAY_IZNI;
export const GITHUB_OLAYLARI = Object.keys(GITHUB_OLAY_IZNI) as GithubOlayi[];

/** Edge Function gizli değerlerinin adları (değerler yalnız Supabase'te durur). */
export const GITHUB_GIZLI_DEGERLERI = ['GITHUB_APP_ID', 'GITHUB_APP_PRIVATE_KEY', 'GITHUB_WEBHOOK_SECRET'] as const;

/** Webhook'u alan Edge Function'ın adı. */
export const GITHUB_ALIS_FONKSIYONU = 'ingest-github';

export interface GithubKayitSecenekleri {
    /** GitHub'da benzersiz uygulama adı (en çok 34 karakter); izlenen projelerin adı verilmez. */
    ad: string;
    /** Ajan Paneli projesinin adresi: https://<proje-ref>.supabase.co */
    projeAdresi: string;
    /** Uygulamanın ana sayfası: panelin açıldığı adres. */
    anaSayfa: string;
    /** Uygulama bir kuruluşa kaydedilecekse kuruluşun GitHub adı; boşsa kişisel hesap. */
    kurulus?: string;
}

const httpsAdresi = (deger: string, ad: string): URL => {
    let adres: URL;
    try {
        adres = new URL(deger);
    } catch {
        throw new Error(`${ad} geçerli bir adres değil.`);
    }
    if (adres.protocol !== 'https:') throw new Error(`${ad} https ile başlamalı.`);
    return adres;
};

/** Webhook adresi: projenin `ingest-github` fonksiyonu. */
export const githubWebhookAdresi = (projeAdresi: string): string => {
    const adres = httpsAdresi(projeAdresi, 'Proje adresi');
    return `${adres.origin}/functions/v1/${GITHUB_ALIS_FONKSIYONU}`;
};

/** GitHub'ın "New GitHub App" sayfasını izinler, olaylar ve webhook adresiyle doldurulmuş açan bağlantı. */
export const githubKayitAdresi = (secenekler: GithubKayitSecenekleri): string => {
    const ad = secenekler.ad.trim();
    if (!ad || ad.length > 34) throw new Error('Uygulama adı 1–34 karakter olmalı.');
    const kurulus = secenekler.kurulus?.trim();
    if (kurulus && !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(kurulus)) throw new Error('Kuruluş adı geçerli bir GitHub adı değil.');
    const anaSayfa = httpsAdresi(secenekler.anaSayfa, 'Ana sayfa').href;

    const parametreler = new URLSearchParams({
        name: ad,
        description: 'Ajan Paneli: işleri, PR\'ları, CI\'ı ve review\'ları salt okunur izler.',
        url: anaSayfa,
        public: 'false',
        webhook_active: 'true',
        webhook_url: githubWebhookAdresi(secenekler.projeAdresi),
    });
    for (const [izin, duzey] of Object.entries(GITHUB_IZINLERI)) parametreler.append(izin, duzey);
    for (const olay of GITHUB_OLAYLARI) parametreler.append('events[]', olay);

    const yol = kurulus ? `organizations/${kurulus}/settings/apps/new` : 'settings/apps/new';
    return `https://github.com/${yol}?${parametreler}`;
};
