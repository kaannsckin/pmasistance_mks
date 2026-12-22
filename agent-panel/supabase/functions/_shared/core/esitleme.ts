/**
 * GitHub eşitlemesi (`github-sync`): geçmişi içe aktarır ve kaçan webhook'ları tamamlar. API'den okunan her kayıt,
 * webhook olayı biçiminde (`<olay>.sync`) inbox'a yazılır; aynı bağdaştırıcı ve aynı yazma yolu işler, profil
 * değişince de buradan yeniden işlenir. Değişmemiş kayıt aynı tekilleştirme anahtarını taşır, ikinci kez yazılmaz.
 *
 * Eşitleme sayfa sayfa ilerler ve kaldığı yer kaynakta saklanır: Edge Function süresi yetmezse sonraki çağrı sürdürür.
 * Sıra: issue'lar, PR'lar (commit, review ve kontrolleriyle), varsayılan dalın commit'leri, pano ve kataloglar. PR
 * commit'leri ana dalınkilerden önce gelir: commit, ilk görüldüğü dala bağlanır.
 */
import { GITHUB_ESITLEME_KIRPMA, kirp, type EsitlemeOlayi, type InboxKaydi } from './githubAlis.ts';
import { GithubHatasi, type GithubIstemcisi } from './githubApi.ts';
import { profilDogrula, type ProjectProfile } from './profil.ts';
import { dosyaKimligi } from './yazim.ts';

const GUN = 86_400_000;
/** İlk içe aktarmada okunan geçmiş; kaynağın `config.historyDays` ayarıyla değişir. */
export const GECMIS_GUN = 90;
/** Gece eşitlemesi son eşitlemeden bir gün öncesinden başlar (geç işlenen olaylar, saat farkı). */
const ORTUSME = GUN;
const SAYFA = 100;
const PR_SAYFASI = 20;
const EN_COK_SAYFA = 50;
const ES_ZAMANLI = 5;
const EN_COK_HATA = 5;

const ASAMALAR = ['issues', 'pulls', 'commits', 'files'] as const;

export interface EsitlemeDurumu {
    /** Bu eşitlemenin başladığı an; biterse `last_synced_at` olur. */
    basladi: string;
    /** Bu andan sonra değişenler okunur. */
    itibaren: string;
    /** Profildeki depo sırası. */
    depo: number;
    asama: typeof ASAMALAR[number];
    sayfa: number;
    /** Art arda geçici hata sayısı. */
    hata: number;
    /** Bu andan önce denenmez (istek sınırı ya da geçici hata). */
    bekle: string | null;
    sorunlar: string[];
}

export interface EsitlemeKaynagi {
    id: string;
    workspace_id: string;
    project_id: string;
    config: unknown;
    profil: unknown;
    profil_surumu: number;
    last_synced_at: string | null;
    durum: EsitlemeDurumu | null;
    /** Profil değişince artar; eski sıra numarasıyla durum yazılmaz, eşitleme baştan başlar. */
    sira: number;
}

export interface EsitlemeDeposu {
    /** Eşitleme bekleyen etkin GitHub kaynakları. */
    kaynaklar(): Promise<EsitlemeKaynagi[]>;
    inboxaYaz(kayitlar: InboxKaydi[]): Promise<number>;
    /** Kaldığı yeri yazar; kaynağın sırası bu arada değiştiyse yazmaz ve `false` döner. */
    durumYaz(kaynak: EsitlemeKaynagi, durum: EsitlemeDurumu): Promise<boolean>;
    /** Eşitlemeyi kapatır; `sonEsitleme` boşsa önceki değer kalır. */
    bitir(kaynak: EsitlemeKaynagi, sonEsitleme: string | null, sorun: string | null): Promise<void>;
    /** Profilde artık yazılı olmayan dosyalardan gelen işlerin o kaynağını kapatır. */
    dosyalariKapat(projeId: string, kalanlar: string[]): Promise<void>;
}

type Nesne = Record<string, unknown>;
const nesne = (deger: unknown): Nesne => (typeof deger === 'object' && deger !== null && !Array.isArray(deger) ? deger as Nesne : {});
const dizi = (deger: unknown): Nesne[] => (Array.isArray(deger) ? deger.map(nesne) : []);

/** Olmayan alt kaynak (boş depo, kapalı issue'lar, silinmiş commit) boş liste sayılır. */
const listeOku = async (api: GithubIstemcisi, depo: string, yol: string, alan?: string): Promise<Nesne[]> => {
    try {
        const yanit = await api.oku(depo, yol);
        return dizi(alan ? nesne(yanit)[alan] : yanit);
    } catch (hata) {
        if (hata instanceof GithubHatasi && hata.tur === 'yok') return [];
        throw hata;
    }
};

const butunSayfalar = async (api: GithubIstemcisi, depo: string, yol: string, enCok: number, alan?: string): Promise<Nesne[]> => {
    const sonuc: Nesne[] = [];
    for (let sayfa = 1; sayfa <= enCok; sayfa++) {
        const parca = await listeOku(api, depo, `${yol}?per_page=${SAYFA}&page=${sayfa}`, alan);
        sonuc.push(...parca);
        if (parca.length < SAYFA) break;
    }
    return sonuc;
};

/** API'deki commit'i push olayındaki biçime çevirir. */
const pushCommiti = (c: Nesne): Nesne => {
    const ic = nesne(c.commit);
    const kisi = (rol: 'author' | 'committer'): Nesne => ({ name: nesne(ic[rol]).name, username: nesne(c[rol]).login });
    return {
        id: c.sha, message: ic.message, url: c.html_url, timestamp: nesne(ic.committer).date, author: kisi('author'), committer: kisi('committer'),
    };
};

interface AdimBaglami {
    api: GithubIstemcisi;
    depo: EsitlemeDeposu;
    kaynak: EsitlemeKaynagi;
    profil: ProjectProfile;
}

/** Bir sayfayı okuyup yazar; aşamada okunacak sayfa kaldıysa `true`. */
const sayfaIsle = async (durum: EsitlemeDurumu, repo: string, { api, depo, kaynak, profil }: AdimBaglami): Promise<boolean> => {
    const bilgi = nesne(await api.oku(repo, ''));
    const ad = String(bilgi.full_name);
    if (ad.toLowerCase() !== repo.toLowerCase()) throw new GithubHatasi('erisim', 'Deponun adı değişmiş; profilde güncelleyin.');
    const repository = { id: bilgi.id, full_name: ad, default_branch: bilgi.default_branch };
    const dal = String(bilgi.default_branch);

    const kayitlar: InboxKaydi[] = [];
    const ekle = (olay: EsitlemeOlayi, anahtar: string, yuk: Nesne): void => {
        kayitlar.push({
            workspace_id: kaynak.workspace_id, source_id: kaynak.id, kind: `${olay}.sync`,
            dedupe_key: `sync:${String(bilgi.id)}:${olay}:${anahtar}`.slice(0, 200),
            payload: kirp({ action: 'sync', repository, ...yuk }, GITHUB_ESITLEME_KIRPMA[olay]) as Record<string, unknown>,
        });
    };
    // Kırpma dizileri 100 öğede keser; commit'ler o boyda parçalara bölünür
    const commitleriEkle = (anahtar: string, branch: Nesne, commitler: readonly Nesne[]): void => {
        for (let i = 0; i < commitler.length; i += SAYFA) {
            ekle('commits', `${anahtar}:${i}`, { branch, commits: commitler.slice(i, i + SAYFA).map(pushCommiti) });
        }
    };
    let devam = false;

    if (durum.asama === 'issues') {
        const liste = await listeOku(api, repo,
            `/issues?state=all&since=${encodeURIComponent(durum.itibaren)}&sort=updated&direction=desc&per_page=${SAYFA}&page=${durum.sayfa}`);
        for (const issue of liste) if (!issue.pull_request) ekle('issues', `${String(issue.number)}:${String(issue.updated_at)}`, { issue });
        devam = liste.length === SAYFA;
    } else if (durum.asama === 'pulls') {
        // Yeniden eskiye: okuma sürerken güncellenen PR başa geçer, sonraki sayfada kayıt atlanmaz (yinelenir)
        const liste = await listeOku(api, repo, `/pulls?state=all&sort=updated&direction=desc&per_page=${PR_SAYFASI}&page=${durum.sayfa}`);
        const yeniler = liste.filter(pr => Date.parse(String(pr.updated_at)) >= Date.parse(durum.itibaren));
        for (let i = 0; i < yeniler.length; i += ES_ZAMANLI) {
            await Promise.all(yeniler.slice(i, i + ES_ZAMANLI).map(async pr => {
                const no = String(pr.number);
                const bas = nesne(pr.head);
                const [commitler, reviewlar, kontroller] = await Promise.all([
                    butunSayfalar(api, repo, `/pulls/${no}/commits`, 3),
                    butunSayfalar(api, repo, `/pulls/${no}/reviews`, 3),
                    butunSayfalar(api, repo, `/commits/${String(bas.sha)}/check-runs`, 3, 'check_runs'),
                ]);
                ekle('pull_request', `${no}:${String(pr.updated_at)}`, { pull_request: pr });
                commitleriEkle(`${no}:${String(bas.sha)}`, { repo: nesne(bas.repo).full_name, ref: bas.ref }, commitler);
                for (const review of reviewlar) ekle('pull_request_review', `${String(review.id)}:${String(review.state)}`, { pull_request: pr, review });
                for (const k of kontroller) ekle('check_run', `${String(k.id)}:${String(k.status)}:${String(k.conclusion)}`, { check_run: k });
            }));
        }
        devam = liste.length === PR_SAYFASI && yeniler.length === liste.length;
    } else if (durum.asama === 'commits') {
        const liste = await listeOku(api, repo,
            `/commits?sha=${encodeURIComponent(dal)}&since=${encodeURIComponent(durum.itibaren)}&per_page=${SAYFA}&page=${durum.sayfa}`);
        if (liste.length) commitleriEkle(`${dal.slice(0, 60)}:${String(liste[0].sha)}:${liste.length}`, { repo: ad, ref: dal }, liste);
        devam = liste.length === SAYFA;
    } else if ([...(profil.boards ?? []), ...(profil.catalogs ?? [])].length) {
        const [son] = await listeOku(api, repo, `/commits?sha=${encodeURIComponent(dal)}&per_page=1`);
        if (son) ekle('files', `${String(son.sha)}:v${kaynak.profil_surumu}`, { after: son.sha });
    }
    if (kayitlar.length) await depo.inboxaYaz(kayitlar);
    if (devam && durum.sayfa >= EN_COK_SAYFA) {
        durum.sorunlar.push(`${repo}: kayıt sınırı aşıldı, en eskiler okunmadı.`);
        return false;
    }
    return devam;
};

const baslat = (kaynak: EsitlemeKaynagi, simdi: number): EsitlemeDurumu => {
    const gun = nesne(kaynak.config).historyDays;
    const gecmis = typeof gun === 'number' && gun >= 1 && gun <= 3650 ? gun : GECMIS_GUN;
    const itibaren = kaynak.last_synced_at ? Date.parse(kaynak.last_synced_at) - ORTUSME : simdi - gecmis * GUN;
    return {
        basladi: new Date(simdi).toISOString(), itibaren: new Date(itibaren).toISOString(), depo: 0, asama: 'issues', sayfa: 1, hata: 0,
        bekle: null, sorunlar: [],
    };
};

/** Bir kaynağı süre dolana ya da eşitleme bitene kadar ilerletir. */
const kaynagiEsitle = async (kaynak: EsitlemeKaynagi, api: GithubIstemcisi, depo: EsitlemeDeposu, son: number, simdi: () => number): Promise<void> => {
    const profil = profilDogrula(kaynak.profil);
    if ('hatalar' in profil) {
        await depo.bitir(kaynak, null, 'Proje profili geçersiz.');
        return;
    }
    const durum = structuredClone(kaynak.durum) ?? baslat(kaynak, simdi());
    if (durum.bekle && Date.parse(durum.bekle) > simdi()) return;
    durum.bekle = null;
    const { repos } = profil.profil;

    while (durum.depo < repos.length) {
        if (simdi() >= son) return;
        const repo = repos[durum.depo];
        let depoBitti = false;
        try {
            const devam = await sayfaIsle(durum, repo, { api, depo, kaynak, profil: profil.profil });
            durum.hata = 0;
            if (devam) {
                durum.sayfa++;
            } else {
                durum.sayfa = 1;
                const sonraki = ASAMALAR[ASAMALAR.indexOf(durum.asama) + 1];
                if (sonraki) durum.asama = sonraki;
                else depoBitti = true;
            }
        } catch (hata) {
            if (!(hata instanceof GithubHatasi)) throw hata;
            if (hata.tur === 'sinir') {
                durum.bekle = new Date(hata.bekle ?? simdi() + 60_000).toISOString();
                await depo.durumYaz(kaynak, durum);
                return;
            }
            if (hata.tur === 'gecici' && ++durum.hata < EN_COK_HATA) {
                durum.bekle = new Date(simdi() + 60_000 * 2 ** durum.hata).toISOString();
                await depo.durumYaz(kaynak, durum);
                return;
            }
            // Erişilemeyen depo ötekileri durdurmaz
            durum.sorunlar.push(`${repo}: ${hata.message}`);
            durum.hata = 0;
            depoBitti = true;
        }
        if (depoBitti) {
            durum.depo++;
            durum.asama = 'issues';
            durum.sayfa = 1;
        }
        if (!(await depo.durumYaz(kaynak, durum))) return;
    }

    await depo.dosyalariKapat(kaynak.project_id, [...(profil.profil.boards ?? []), ...(profil.profil.catalogs ?? [])]
        .map(dosya => dosyaKimligi({ repo: dosya.repo ?? repos[0], path: dosya.path })));
    // Okunamayan depo varsa son eşitleme ilerlemez: sonraki gece aynı aralık yeniden okunur
    await depo.bitir(kaynak, durum.sorunlar.length ? null : durum.basladi, durum.sorunlar.join('\n').slice(0, 1900) || null);
};

/** Bekleyen kaynakları sırayla eşitler. Bir kaynağın beklenmeyen hatası ötekileri durdurmaz. */
export const esitle = async (
    api: GithubIstemcisi, depo: EsitlemeDeposu, { son, simdi = Date.now }: { son: number; simdi?: () => number },
): Promise<{ kaynak: number; hata: number }> => {
    const sonuc = { kaynak: 0, hata: 0 };
    for (const kaynak of await depo.kaynaklar()) {
        if (simdi() >= son) break;
        try {
            await kaynagiEsitle(kaynak, api, depo, son, simdi);
            sonuc.kaynak++;
        } catch (hata) {
            sonuc.hata++;
            console.error(`eşitleme ${kaynak.id}: ${hata instanceof Error ? hata.message : String(hata)}`);
        }
    }
    return sonuc;
};
