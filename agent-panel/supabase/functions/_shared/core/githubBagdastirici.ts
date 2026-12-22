/**
 * `github` bağdaştırıcısı: inbox'taki kırpılmış GitHub olayını ortak gözlemlere çevirir
 * (docs/AJAN_PANELI.md › Bağdaştırıcılar). Saf fonksiyondur: aynı girdi her zaman aynı çıktıyı verir; altın
 * çıktılarla test edilir ve inbox'tan yeniden işlenebilir.
 *
 * Gözlemler doğal anahtarlıdır (iş kimliği, çıktının dış kimliği); veritabanı kimliği üretmez. Durum geçişini
 * (önceki durum, `classify`) ve kayıtların birbirine bağlanmasını (iş kimliği desenleri, AP-1.8) yazan taraf yapar.
 * Bağdaştırıcı yalnız kaynağın söylediğini ve bağlama için gereken metinleri çıkarır.
 */
import type { AgentRule, ProjectProfile, Runtime, WorkItemKeyPlace } from './profil.ts';
import { dosyaBuDepoda, profilDeseni } from './profil.ts';
import type { WorkItemState } from './states.ts';

export type YapanTuru = 'human' | 'agent' | 'bot';

export interface Yapan {
    login: string;
    tur: YapanTuru;
    /** Ajan ise profildeki ajan kuralının çalışma ortamı. */
    runtime: Runtime | null;
}

export interface IsGozlemi {
    key: string;
    title: string;
    /** Ortak durum; kaynak durumu söylemiyorsa (ör. etiketsiz açık iş düzenlendi) boş: önceki durum korunur. */
    state: WorkItemState | null;
    /** Kaynağın kendi durumu: `open`, `closed:completed`, `closed:not_planned`. */
    sourceState: string;
    labels: string[];
    milestone: string | null;
    url: string | null;
    zaman: string | null;
}

export interface IsOlayiGozlemi {
    key: string;
    kind: 'opened' | 'closed' | 'reopened' | 'label_added' | 'label_removed' | 'assigned' | 'unassigned' | 'title' | 'milestone' | 'comment';
    from: string | null;
    to: string | null;
    yapan: Yapan | null;
    zaman: string | null;
}

export type CiktiTuru = 'branch' | 'commit' | 'pull_request' | 'check' | 'session_link';

export interface CiktiGozlemi {
    kind: CiktiTuru;
    /** Kaynaktaki kimlik: PR `sahip/ad#12`, dal `sahip/ad:dal`, commit sha, kontrol `check_run:<id>`, oturum bağlantısı. */
    externalId: string;
    ad: string | null;
    url: string | null;
    sha: string | null;
    status: string | null;
    yapan: Yapan | null;
    zaman: string | null;
    /** İş kimliğinin aranacağı metinler (profil `workItemKey.in`); bağlama AP-1.8'de. */
    aramaMetinleri: Partial<Record<WorkItemKeyPlace, string>>;
    /** Dalın dış kimliği (`sahip/ad:dal`): dalın kendisi, commit'in dalı, PR'ın kaynak dalı (fork'ta fork'un deposu). */
    dal: string | null;
    /** Kontrolün ya da oturum bağlantısının ait olduğu PR'lar ve commit'ler (dış kimlik) ya da issue'nun iş kimliği. */
    baglar: string[];
    /** Commit'te `Co-Authored-By` adları (e-posta saklanmaz). */
    ortakYazarlar: string[];
}

export interface ReviewGozlemi {
    pullRequest: string;
    externalId: string;
    reviewer: Yapan;
    /** Yazardan bağımsız mı: aynı hesap ya da aynı çalışma ortamındaki ajansa hayır; yazar bilinmiyorsa boş. */
    independent: boolean | null;
    decision: 'approved' | 'changes_requested' | 'commented' | 'dismissed';
    submittedAt: string | null;
}

export interface KararGozlemi {
    key: string;
    title: string;
    state: 'pending' | 'decided' | 'canceled';
    requestedBy: string | null;
    requestedAt: string | null;
    decidedBy: string | null;
    decidedAt: string | null;
    url: string | null;
    zaman: string | null;
}

export interface GithubGozlemleri {
    isler: IsGozlemi[];
    isOlaylari: IsOlayiGozlemi[];
    ciktilar: CiktiGozlemi[];
    reviewlar: ReviewGozlemi[];
    kararlar: KararGozlemi[];
    /** Varsayılan dala yapılan push'ta değişen pano ve katalog dosyaları (markdown ve json-catalog okur). */
    okunacakDosyalar: { repo: string; path: string; sha: string }[];
}

// ── Yük okuma ───────────────────────────────────────────────────────────────

type Nesne = Record<string, unknown>;
const nesne = (deger: unknown): Nesne => (typeof deger === 'object' && deger !== null && !Array.isArray(deger) ? deger as Nesne : {});
const metin = (deger: unknown): string | null => (typeof deger === 'string' ? deger : null);
const sayiMetni = (deger: unknown): string | null =>
    typeof deger === 'number' && Number.isFinite(deger) ? String(deger) : metin(deger);
const dizi = (deger: unknown): unknown[] => (Array.isArray(deger) ? deger : []);
const adlar = (deger: unknown, alan: string): string[] =>
    dizi(deger).map(oge => metin(nesne(oge)[alan])).filter((ad): ad is string => ad !== null);

const bos = (): GithubGozlemleri => ({ isler: [], isOlaylari: [], ciktilar: [], reviewlar: [], kararlar: [], okunacakDosyalar: [] });

const cikti = (kind: CiktiTuru, externalId: string, ek: Partial<CiktiGozlemi> = {}): CiktiGozlemi => ({
    kind, externalId, ad: null, url: null, sha: null, status: null, yapan: null, zaman: null, aramaMetinleri: {}, dal: null,
    baglar: [], ortakYazarlar: [], ...ek,
});

// ── Yapan ve ajan eşleme ────────────────────────────────────────────────────

export interface AjanIpuclari {
    branch?: string | null;
    login?: string | null;
    trailers?: readonly string[];
}

/** Bir kuralın yazılı her eşleyicisi tutmalı; ilk tutan kuralın çalışma ortamı döner. */
export const ajanEsle = (kurallar: readonly AgentRule[] | undefined, ipucu: AjanIpuclari): Runtime | null => {
    const trailerlar = new Set((ipucu.trailers ?? []).map(ad => ad.toLowerCase()));
    for (const kural of kurallar ?? []) {
        if (kural.branchPrefix !== undefined && !ipucu.branch?.startsWith(kural.branchPrefix)) continue;
        if (kural.botLogin !== undefined && ipucu.login?.toLowerCase() !== kural.botLogin.toLowerCase()) continue;
        if (kural.trailer !== undefined && !trailerlar.has(kural.trailer.toLowerCase())) continue;
        return kural.runtime;
    }
    return null;
};

const yapan = (kullanici: unknown, profil: ProjectProfile, ipucu: AjanIpuclari = {}): Yapan | null => {
    const k = nesne(kullanici);
    const login = metin(k.login);
    if (!login) return null;
    const runtime = ajanEsle(profil.agentRules, { ...ipucu, login });
    if (runtime) return { login, tur: 'agent', runtime };
    const bot = k.type === 'Bot' || login.endsWith('[bot]');
    return { login, tur: bot ? 'bot' : 'human', runtime: null };
};

// ── Metin ayrıştırma ────────────────────────────────────────────────────────

/** Commit mesajının son paragrafındaki trailer'lar (`Ad: değer`); son paragraf trailer değilse boş. */
export const trailerlariAyristir = (mesaj: string): { ad: string; deger: string }[] => {
    const paragraflar = mesaj.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
    if (paragraflar.length < 2) return [];
    const satirlar = paragraflar[paragraflar.length - 1].split('\n').map(satir => satir.trim()).filter(Boolean);
    const trailerlar = satirlar.map(satir => /^([A-Za-z][A-Za-z0-9-]*):\s*(.+)$/.exec(satir));
    if (trailerlar.some(eslesme => !eslesme)) return [];
    return trailerlar.map(eslesme => ({ ad: eslesme![1], deger: eslesme![2].trim() }));
};

/** `Ad Soyad <e-posta>` → `Ad Soyad` (e-posta saklanmaz). */
const epostasiz = (deger: string): string => deger.replace(/\s*<[^>]*>\s*$/, '').trim();

/** Profildeki desenlerle metinden oturum bağlantılarını çıkarır (birinci yakalama grubu). */
const desenleBul = (metinler: readonly (string | null)[], desenler: readonly string[] | undefined): string[] => {
    const bulunan: string[] = [];
    for (const kaynak of desenler ?? []) {
        const desen = new RegExp(profilDeseni(kaynak).source, 'gu');
        for (const m of metinler) {
            for (const eslesme of (m ?? '').matchAll(desen)) {
                const deger = eslesme[1];
                if (deger && !bulunan.includes(deger)) bulunan.push(deger);
            }
        }
    }
    return bulunan;
};

// ── Kimlikler ───────────────────────────────────────────────────────────────

/** Issue'nun iş kimliği: tek depolu profilde `#12`, çok depoluda `sahip/ad#12` (iş kimliği projede tekil). */
export const issueAnahtari = (profil: ProjectProfile, depo: string, numara: string): string =>
    (profil.repos?.length ?? 0) > 1 ? `${depo}#${numara}` : `#${numara}`;

const prKimligi = (depo: string, numara: string): string => `${depo}#${numara}`;
const dalKimligi = (depo: string, dal: string): string => `${depo}:${dal}`;

// ── Olaylar ─────────────────────────────────────────────────────────────────

const issueDurumu = (issue: Nesne, profil: ProjectProfile, eylem: string | null): { state: WorkItemState | null; sourceState: string } => {
    if (issue.state === 'closed') {
        const neden = metin(issue.state_reason) ?? 'completed';
        return { state: neden === 'not_planned' ? 'canceled' : 'done', sourceState: `closed:${neden}` };
    }
    const onek = profil.states?.labelPrefix;
    const eslemeler = profil.states?.map ?? {};
    for (const etiket of adlar(issue.labels, 'name')) {
        if (onek && etiket.startsWith(onek) && Object.hasOwn(eslemeler, etiket.slice(onek.length))) {
            return { state: eslemeler[etiket.slice(onek.length)], sourceState: 'open' };
        }
    }
    return { state: eylem === 'opened' || eylem === 'reopened' ? 'backlog' : null, sourceState: 'open' };
};

const issueOlayi = (eylem: string | null, yuk: Nesne, key: string, kim: Yapan | null, zaman: string | null): IsOlayiGozlemi | null => {
    const olay = (kind: IsOlayiGozlemi['kind'], from: string | null = null, to: string | null = null): IsOlayiGozlemi =>
        ({ key, kind, from, to, yapan: kim, zaman });
    const issue = nesne(yuk.issue);
    switch (eylem) {
        case 'opened': return olay('opened');
        case 'closed': return olay('closed', null, metin(issue.state_reason) ?? 'completed');
        case 'reopened': return olay('reopened');
        case 'labeled': return olay('label_added', null, metin(nesne(yuk.label).name));
        case 'unlabeled': return olay('label_removed', metin(nesne(yuk.label).name));
        case 'assigned': return olay('assigned', null, metin(nesne(yuk.assignee).login));
        case 'unassigned': return olay('unassigned', metin(nesne(yuk.assignee).login));
        case 'milestoned': return olay('milestone', null, metin(nesne(issue.milestone).title));
        case 'demilestoned': return olay('milestone', null, null);
        case 'edited': {
            const onceki = metin(nesne(nesne(yuk.changes).title).from);
            return onceki === null ? null : olay('title', onceki, metin(issue.title));
        }
        default: return null;
    }
};

const issues = (yuk: Nesne, eylem: string | null, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const issue = nesne(yuk.issue);
    const numara = sayiMetni(issue.number);
    if (!numara) return;
    const key = issueAnahtari(profil, depo, numara);
    const etiketler = adlar(issue.labels, 'name');
    const zaman = metin(issue.updated_at);
    const kim = yapan(yuk.sender, profil);

    const kararEtiketleri = new Set((profil.decisions?.labels ?? []).map(ad => ad.toLowerCase()));
    if (etiketler.some(ad => kararEtiketleri.has(ad.toLowerCase()))) {
        const kapali = issue.state === 'closed';
        const iptal = kapali && issue.state_reason === 'not_planned';
        sonuc.kararlar.push({
            key, title: metin(issue.title) ?? '', state: !kapali ? 'pending' : iptal ? 'canceled' : 'decided',
            requestedBy: metin(nesne(issue.user).login), requestedAt: metin(issue.created_at),
            decidedBy: kapali && !iptal ? kim?.login ?? null : null, decidedAt: kapali && !iptal ? metin(issue.closed_at) : null,
            url: metin(issue.html_url), zaman,
        });
        return;
    }

    const { state, sourceState } = issueDurumu(issue, profil, eylem);
    sonuc.isler.push({
        key, title: metin(issue.title) ?? '', state, sourceState, labels: etiketler,
        milestone: metin(nesne(issue.milestone).title), url: metin(issue.html_url), zaman,
    });
    const olay = issueOlayi(eylem, yuk, key, kim, zaman);
    if (olay) sonuc.isOlaylari.push(olay);
};

const prCiktilari = (pr: Nesne, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): string | null => {
    const numara = sayiMetni(pr.number);
    if (!numara) return null;
    const kimlik = prKimligi(depo, numara);
    const dal = metin(nesne(pr.head).ref);
    // Fork silinmişse depo boştur: dal, bu depodaki aynı adlı dal sayılmaz.
    const dalDeposu = metin(nesne(nesne(pr.head).repo).full_name);
    const govde = metin(pr.body);
    const durum = pr.merged === true || metin(pr.merged_at) ? 'merged' : pr.state === 'closed' ? 'closed' : pr.draft === true ? 'draft' : 'open';
    const kim = yapan(pr.user, profil, { branch: dal });
    const aramaMetinleri: CiktiGozlemi['aramaMetinleri'] = {};
    if (dal) aramaMetinleri.branch = dal;
    if (metin(pr.title)) aramaMetinleri.pr_title = metin(pr.title)!;
    if (govde) aramaMetinleri.pr_body = govde;
    sonuc.ciktilar.push(cikti('pull_request', kimlik, {
        ad: metin(pr.title), url: metin(pr.html_url), sha: metin(nesne(pr.head).sha), status: durum, yapan: kim,
        zaman: metin(pr.updated_at), aramaMetinleri, dal: dal && dalDeposu ? dalKimligi(dalDeposu, dal) : null,
    }));
    for (const baglanti of desenleBul([govde], profil.sessionLinks?.prBodyPatterns)) {
        sonuc.ciktilar.push(cikti('session_link', baglanti, { yapan: kim, zaman: metin(pr.updated_at), baglar: [kimlik] }));
    }
    return kimlik;
};

const pullRequest = (yuk: Nesne, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    prCiktilari(nesne(yuk.pull_request), depo, profil, sonuc);
};

const REVIEW_KARARI: Record<string, ReviewGozlemi['decision']> = {
    approved: 'approved', changes_requested: 'changes_requested', commented: 'commented', dismissed: 'dismissed',
};

const pullRequestReview = (yuk: Nesne, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const pr = nesne(yuk.pull_request);
    const review = nesne(yuk.review);
    const numara = sayiMetni(pr.number);
    const kimlik = sayiMetni(review.id);
    const karar = REVIEW_KARARI[(metin(review.state) ?? '').toLowerCase()];
    const inceleyen = yapan(review.user, profil);
    if (!numara || !kimlik || !karar || !inceleyen) return;
    const yazar = yapan(pr.user, profil, { branch: metin(nesne(pr.head).ref) });
    const bagimsiz = !yazar ? null
        : yazar.login.toLowerCase() === inceleyen.login.toLowerCase() ? false
        : yazar.runtime !== null && yazar.runtime === inceleyen.runtime ? false
        : true;
    sonuc.reviewlar.push({
        pullRequest: prKimligi(depo, numara), externalId: kimlik, reviewer: inceleyen, independent: bagimsiz,
        decision: karar, submittedAt: metin(review.submitted_at),
    });
};

const issueComment = (yuk: Nesne, eylem: string | null, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const issue = nesne(yuk.issue);
    const yorum = nesne(yuk.comment);
    const numara = sayiMetni(issue.number);
    if (!numara || eylem !== 'created') return;
    const prYorumu = Object.keys(nesne(issue.pull_request)).length > 0;
    const kim = yapan(yorum.user, profil);
    const zaman = metin(yorum.created_at);
    const kimlik = prYorumu ? prKimligi(depo, numara) : issueAnahtari(profil, depo, numara);
    if (!prYorumu) sonuc.isOlaylari.push({ key: kimlik, kind: 'comment', from: null, to: null, yapan: kim, zaman });
    for (const baglanti of desenleBul([metin(yorum.body)], profil.sessionLinks?.prBodyPatterns)) {
        sonuc.ciktilar.push(cikti('session_link', baglanti, { yapan: kim, zaman, baglar: [kimlik] }));
    }
};

/** Bir dalın commit'leri ve trailer'larındaki oturumlar. `dalDeposu` boşsa (silinmiş fork) commit'ler dala bağlanmaz. */
const commitler = (liste: unknown, dalDeposu: string | null, dal: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const oturumTrailerlari = new Set((profil.sessionLinks?.trailers ?? []).map(ad => ad.toLowerCase()));
    for (const c of dizi(liste).map(nesne)) {
        const sha = metin(c.id);
        if (!sha) continue;
        const mesaj = metin(c.message) ?? '';
        const trailerlar = trailerlariAyristir(mesaj);
        const yazar = nesne(c.author);
        const kim = yapan({ login: metin(yazar.username) ?? metin(yazar.name) }, profil, { branch: dal, trailers: trailerlar.map(t => t.ad) });
        sonuc.ciktilar.push(cikti('commit', sha, {
            ad: mesaj.split('\n')[0] || null, url: metin(c.url), sha, yapan: kim, zaman: metin(c.timestamp),
            aramaMetinleri: { commit: mesaj, branch: dal }, dal: dalDeposu ? dalKimligi(dalDeposu, dal) : null,
            ortakYazarlar: trailerlar.filter(t => t.ad.toLowerCase() === 'co-authored-by').map(t => epostasiz(t.deger)),
        }));
        for (const t of trailerlar.filter(t => oturumTrailerlari.has(t.ad.toLowerCase()))) {
            sonuc.ciktilar.push(cikti('session_link', t.deger, { yapan: kim, zaman: metin(c.timestamp), baglar: [sha] }));
        }
    }
};

/** Dosya tanımlarından bu depoda olanlar; `degisen` verilirse yalnız değişenler. */
const dosyalariEkle = (depo: string, sha: string, profil: ProjectProfile, sonuc: GithubGozlemleri, degisen?: ReadonlySet<string>): void => {
    for (const dosya of [...(profil.boards ?? []), ...(profil.catalogs ?? [])]) {
        if (dosyaBuDepoda(profil, dosya, depo) && (!degisen || degisen.has(dosya.path))) {
            sonuc.okunacakDosyalar.push({ repo: depo, path: dosya.path, sha });
        }
    }
};

const push = (yuk: Nesne, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const ref = metin(yuk.ref) ?? '';
    if (!ref.startsWith('refs/heads/')) return;
    const dal = ref.slice('refs/heads/'.length);
    const son = metin(yuk.after);
    const zaman = metin(nesne(yuk.head_commit).timestamp);
    const iten = yapan(yuk.sender, profil, { branch: dal });
    sonuc.ciktilar.push(cikti('branch', dalKimligi(depo, dal), {
        ad: dal, sha: yuk.deleted === true ? null : son, status: yuk.deleted === true ? 'deleted' : yuk.created === true ? 'created' : 'updated',
        yapan: iten, zaman, aramaMetinleri: { branch: dal }, dal: dalKimligi(depo, dal),
    }));

    commitler(yuk.commits, depo, dal, profil, sonuc);
    const degisen = new Set<string>();
    for (const c of dizi(yuk.commits).map(nesne)) {
        for (const alan of ['added', 'modified', 'removed'] as const) for (const yol of dizi(c[alan])) if (typeof yol === 'string') degisen.add(yol);
    }

    // Pano ve kataloglar yalnız varsayılan dalda okunur.
    const varsayilan = metin(nesne(yuk.repository).default_branch);
    if (!son || yuk.deleted === true || !varsayilan || dal !== varsayilan) return;
    dosyalariEkle(depo, son, profil, sonuc, degisen);
};

// Eşitleme kayıtları (esitleme.ts): webhook'ta karşılığı olmayan iki tür.
const commitEsitleme = (yuk: Nesne, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const dal = nesne(yuk.branch);
    commitler(yuk.commits, metin(dal.repo), metin(dal.ref) ?? '', profil, sonuc);
};

const dosyaEsitleme = (yuk: Nesne, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const sha = metin(yuk.after);
    if (sha) dosyalariEkle(depo, sha, profil, sonuc);
};

const prBaglari = (deger: unknown, depo: string): string[] =>
    dizi(deger).map(pr => sayiMetni(nesne(pr).number)).filter((n): n is string => n !== null).map(n => prKimligi(depo, n));

const kontrol = (olay: 'check_run' | 'check_suite' | 'workflow_run', yuk: Nesne, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const k = nesne(yuk[olay]);
    const id = sayiMetni(k.id);
    if (!id) return;
    const kimlik = olay === 'workflow_run' ? `workflow_run:${id}:${sayiMetni(k.run_attempt) ?? '1'}` : `${olay}:${id}`;
    const ad = olay === 'check_suite' ? metin(nesne(k.app).slug) : metin(k.name);
    const zaman = metin(k.completed_at) ?? metin(k.updated_at) ?? metin(k.started_at) ?? metin(k.created_at);
    sonuc.ciktilar.push(cikti('check', kimlik, {
        ad, url: metin(k.html_url), sha: metin(k.head_sha), status: metin(k.conclusion) ?? metin(k.status),
        yapan: olay === 'workflow_run' ? yapan(k.actor, profil, { branch: metin(k.head_branch) }) : null, zaman,
        baglar: prBaglari(k.pull_requests, depo),
    }));
};

const dalOlayi = (olay: 'create' | 'delete', yuk: Nesne, depo: string, profil: ProjectProfile, sonuc: GithubGozlemleri): void => {
    const dal = metin(yuk.ref);
    if (yuk.ref_type !== 'branch' || !dal) return;
    sonuc.ciktilar.push(cikti('branch', dalKimligi(depo, dal), {
        ad: dal, status: olay === 'create' ? 'created' : 'deleted', yapan: yapan(yuk.sender, profil, { branch: dal }),
        aramaMetinleri: { branch: dal }, dal: dalKimligi(depo, dal),
    }));
};

/**
 * Bir inbox kaydını gözlemlere çevirir. `tur` inbox'taki türdür (`pull_request.opened`, `push`); bilinmeyen tür ve
 * depo bilgisi olmayan yük boş sonuç verir. `label` olayı (depo etiketi oluşturma, silme) iş üretmez.
 */
export const githubNormallestir = (tur: string, yuk: unknown, profil: ProjectProfile): GithubGozlemleri => {
    const sonuc = bos();
    const y = nesne(yuk);
    const depo = metin(nesne(y.repository).full_name);
    if (!depo) return sonuc;
    const [olay, eylem = null] = tur.split('.', 2) as [string, string | undefined];
    switch (olay) {
        case 'issues': issues(y, eylem, depo, profil, sonuc); break;
        case 'issue_comment': issueComment(y, eylem, depo, profil, sonuc); break;
        case 'pull_request': pullRequest(y, depo, profil, sonuc); break;
        case 'pull_request_review': pullRequestReview(y, depo, profil, sonuc); break;
        case 'push': push(y, depo, profil, sonuc); break;
        case 'check_run': case 'check_suite': case 'workflow_run': kontrol(olay, y, depo, profil, sonuc); break;
        case 'create': case 'delete': dalOlayi(olay, y, depo, profil, sonuc); break;
        case 'commits': commitEsitleme(y, profil, sonuc); break;
        case 'files': dosyaEsitleme(y, depo, profil, sonuc); break;
        default: break;
    }
    return sonuc;
};
