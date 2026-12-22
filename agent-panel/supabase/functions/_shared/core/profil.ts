/**
 * Proje profili: şema ve doğrulayıcı (docs/AJAN_PANELI.md › Proje profili).
 *
 * Profil `projects.profile` alanında durur; projeye özgü her ayar buradadır, depoda değil. Doğrulayıcı saf ve
 * bağımlılıksızdır: aynı kod Edge Function'da (bağdaştırıcılar) ve tarayıcıda (profil düzenleyici) çalışır. Bütün
 * hataları birlikte, alan yoluyla (`boards[0].stateMap.Bitti`) döner. Bilinmeyen alan hatadır: yazım yanlışı sessizce
 * yok sayılmaz. Desenler derlenerek denetlenir ve bağdaştırıcılar onları `profilDeseni` ile aynı biçimde derler.
 */
import { WORK_ITEM_STATES, type WorkItemState } from './states.ts';

/** Çalışma ortamı kataloğundaki kimlikler (docs/AJAN_PANELI.md › Çalışma ortamı kataloğu). */
export const RUNTIMES = [
    'claude_code', 'codex', 'codex_cloud', 'copilot', 'cursor', 'gemini', 'jules', 'antigravity', 'managed_agents',
    'unknown',
] as const;
export type Runtime = typeof RUNTIMES[number];

/** İş kimliğinin arandığı yerler. */
export const WORK_ITEM_KEY_PLACES = ['branch', 'pr_title', 'pr_body', 'commit'] as const;
export type WorkItemKeyPlace = typeof WORK_ITEM_KEY_PLACES[number];

/** "Bitti" kuralı: işin `accepted` sayılması için gereken kanıt. */
export const DONE_RULES = ['merged', 'merged_and_ci_green'] as const;
export type DoneRule = typeof DONE_RULES[number];

/** Sinyaller (docs/AJAN_PANELI.md › Sinyaller); eşiği olanlar `threshold` alır. */
export const SIGNAL_KINDS = [
    'duplicate_run', 'done_without_evidence', 'self_review', 'ci_repeat_fail', 'stale_run', 'idle_routine',
    'decision_age', 'trace_gap', 'compaction_storm', 'budget', 'file_conflict', 'source_mismatch',
] as const;
export type SignalKind = typeof SIGNAL_KINDS[number];
export const THRESHOLD_SIGNALS: readonly SignalKind[] = ['ci_repeat_fail', 'stale_run', 'decision_age', 'compaction_storm', 'budget'];

export type StateMap = Record<string, WorkItemState>;

export interface TableBoard {
    /** Birden fazla depo varken zorunlu; `repos` içinden. */
    repo?: string;
    path: string;
    format: 'table';
    columns: { key?: string; title: string; state?: string };
    /** `columns.state` varsa zorunlu: hücre metni → ortak durum. */
    stateMap?: StateMap;
}

/** Onay kutulu liste: işaretli satır `done`, işaretsiz `ready`. */
export interface ChecklistBoard {
    repo?: string;
    path: string;
    format: 'checklist';
}

export type Board = TableBoard | ChecklistBoard;

export interface Catalog {
    repo?: string;
    path: string;
    /** Öğe dizisinin yolu: nokta ve `[*]` (ör. `paketler[*].isler`). */
    items: string;
    /** Öğe içindeki alan yolları (nokta). */
    fields: { key: string; title: string; state?: string };
    stateMap?: StateMap;
}

/** En az bir eşleyici: dal öneki, trailer adı ya da bot hesabı. */
export interface AgentRule {
    branchPrefix?: string;
    trailer?: string;
    botLogin?: string;
    runtime: Runtime;
}

export interface SignalSetting {
    enabled?: boolean;
    threshold?: number;
}

export interface ProjectProfile {
    repos: string[];
    workItemKey?: { patterns: string[]; in: WorkItemKeyPlace[] };
    states?: { labelPrefix: string; map: StateMap };
    boards?: Board[];
    catalogs?: Catalog[];
    decisions?: { labels?: string[]; paths?: string[] };
    agentRules?: AgentRule[];
    sessionLinks?: { trailers?: string[]; prBodyPatterns?: string[] };
    doneRule?: DoneRule;
    signals?: Partial<Record<SignalKind, SignalSetting>>;
}

export interface ProfilHatasi {
    /** Alan yolu (`boards[0].stateMap.Bitti`); profilin kendisi için boş. */
    yol: string;
    ileti: string;
}

export type ProfilSonucu =
    | { gecerli: true; profil: ProjectProfile }
    | { gecerli: false; hatalar: ProfilHatasi[] };

// Sınırlar: profil elle yazılır; aşırı büyük değer yanlışlıktır ve bağdaştırıcıyı yavaşlatır.
const EN_UZUN_METIN = 200;
const EN_UZUN_DESEN = 200;
const EN_COK_OGE = 50;
const EN_COK_DEPO = 20;

/** Profildeki bir deseni bağdaştırıcıların kullandığı biçimde derler (Unicode kipi). */
export const profilDeseni = (kaynak: string): RegExp => new RegExp(kaynak, 'u');

/** Pano ya da katalog dosyası bu depoda mı; tek depolu profilde dosyanın deposu yazılmaz. */
export const dosyaBuDepoda = (profil: ProjectProfile, dosya: { repo?: string }, depo: string): boolean =>
    dosya.repo === undefined ? profil.repos.length === 1 : dosya.repo.toLowerCase() === depo.toLowerCase();

type Yol = readonly (string | number)[];
type Nesne = Record<string, unknown>;

const DUZ_AD = /^[A-Za-z_$][\w$]*$/;

export const yolYaz = (yol: Yol): string => yol.reduce<string>((metin, parca) => {
    if (typeof parca === 'number') return `${metin}[${parca}]`;
    if (!DUZ_AD.test(parca)) return `${metin}[${JSON.stringify(parca)}]`;
    return metin ? `${metin}.${parca}` : parca;
}, '');

const DEPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
const TRAILER = /^[A-Za-z][A-Za-z0-9-]*$/;
const BOT = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\[bot\])?$/;
const ALAN_PARCASI = /^[A-Za-z_][\w-]*$/;

class Denetci {
    readonly hatalar: ProfilHatasi[] = [];

    hata(yol: Yol, ileti: string): void {
        this.hatalar.push({ yol: yolYaz(yol), ileti });
    }

    /** Alan adları serbest nesne (ör. durum eşlemesi). */
    kayit(yol: Yol, deger: unknown): Nesne | null {
        if (typeof deger === 'object' && deger !== null && !Array.isArray(deger)) return deger as Nesne;
        this.hata(yol, 'Nesne olmalı.');
        return null;
    }

    /** Nesneyi ve alan adlarını denetler; `alanlar` değeri alanın zorunlu olup olmadığıdır. */
    nesne(yol: Yol, deger: unknown, alanlar: Record<string, boolean>): Nesne | null {
        const nesne = this.kayit(yol, deger);
        if (!nesne) return null;
        for (const ad of Object.keys(nesne)) {
            if (!Object.hasOwn(alanlar, ad)) this.hata([...yol, ad], `Bilinmeyen alan. Geçerli alanlar: ${Object.keys(alanlar).join(', ')}.`);
        }
        for (const [ad, zorunlu] of Object.entries(alanlar)) {
            if (zorunlu && nesne[ad] === undefined) this.hata([...yol, ad], 'Zorunlu alan eksik.');
        }
        return nesne;
    }

    metin(yol: Yol, deger: unknown, en = EN_UZUN_METIN): deger is string {
        if (typeof deger !== 'string') {
            this.hata(yol, 'Metin olmalı.');
            return false;
        }
        if (!deger.trim()) {
            this.hata(yol, 'Boş olamaz.');
            return false;
        }
        if (deger.length > en) {
            this.hata(yol, `En çok ${en} karakter olabilir.`);
            return false;
        }
        return true;
    }

    liste(yol: Yol, deger: unknown, en = EN_COK_OGE): unknown[] | null {
        if (!Array.isArray(deger)) {
            this.hata(yol, 'Liste olmalı.');
            return null;
        }
        if (deger.length === 0) {
            this.hata(yol, 'En az bir öğe olmalı.');
            return null;
        }
        if (deger.length > en) {
            this.hata(yol, `En çok ${en} öğe olabilir.`);
            return null;
        }
        return deger;
    }

    /** Metin listesi; tekrarlar (büyük-küçük harf duyarsız) hatadır. */
    metinler(
        yol: Yol, deger: unknown, tek: (yol: Yol, oge: unknown) => boolean = (y, o) => this.metin(y, o), en = EN_COK_OGE,
    ): string[] {
        const liste = this.liste(yol, deger, en);
        if (!liste) return [];
        const gorulen = new Set<string>();
        liste.forEach((oge, i) => {
            if (!tek([...yol, i], oge)) return;
            const anahtar = (oge as string).toLowerCase();
            if (gorulen.has(anahtar)) this.hata([...yol, i], `Tekrarlanmış değer: "${oge as string}".`);
            gorulen.add(anahtar);
        });
        return liste.filter((oge): oge is string => typeof oge === 'string');
    }

    secenek<T extends string>(yol: Yol, deger: unknown, secenekler: readonly T[]): deger is T {
        if (typeof deger === 'string' && (secenekler as readonly string[]).includes(deger)) return true;
        this.hata(yol, `Şunlardan biri olmalı: ${secenekler.join(', ')}.`);
        return false;
    }

    desen(yol: Yol, deger: unknown, yakalamaGerekir: boolean): void {
        if (!this.metin(yol, deger, EN_UZUN_DESEN)) return;
        let desen: RegExp;
        try {
            desen = profilDeseni(deger);
        } catch (hata) {
            this.hata(yol, `Desen derlenemedi: ${hata instanceof Error ? hata.message : String(hata)}`);
            return;
        }
        if (desen.test('')) {
            this.hata(yol, 'Desen boş metinle eşleşiyor; her metinde eşleşir.');
            return;
        }
        // Grup sayısı: boş seçenek eklenen desen boş metinle eşleşir, sonuç dizisi her grup için bir öğe taşır.
        const gruplar = (new RegExp(`${deger}|`, 'u').exec('')?.length ?? 1) - 1;
        if (yakalamaGerekir && gruplar < 1) this.hata(yol, 'Kimliği yakalayan bir grup içermeli: ör. "#(\\d+)".');
    }

    durumEslemesi(yol: Yol, deger: unknown): void {
        const nesne = this.kayit(yol, deger);
        if (!nesne) return;
        const anahtarlar = Object.keys(nesne);
        if (anahtarlar.length === 0) this.hata(yol, 'En az bir eşleme olmalı.');
        if (anahtarlar.length > EN_COK_OGE) this.hata(yol, `En çok ${EN_COK_OGE} eşleme olabilir.`);
        for (const anahtar of anahtarlar) {
            if (!anahtar.trim()) this.hata([...yol, anahtar], 'Eşlenen metin boş olamaz.');
            this.secenek([...yol, anahtar], nesne[anahtar], WORK_ITEM_STATES);
        }
    }

    /** Depo içi göreli dosya yolu. */
    dosyaYolu(yol: Yol, deger: unknown, uzantilar: readonly string[]): void {
        if (!this.metin(yol, deger)) return;
        const parcalar = deger.split('/');
        if (deger.startsWith('/') || deger.includes('\\') || parcalar.some(p => p === '' || p === '.' || p === '..')) {
            this.hata(yol, 'Depo köküne göre göreli yol olmalı (ör. docs/PANO.md); "/", "\\", "." ve ".." parçaları kullanılmaz.');
            return;
        }
        if (!uzantilar.some(uzanti => deger.toLowerCase().endsWith(uzanti))) {
            this.hata(yol, `Dosya uzantısı şunlardan biri olmalı: ${uzantilar.join(', ')}.`);
        }
    }

    /** Nokta ile ayrılmış alan yolu; `dizi` ise parçalar `[*]` ile bitebilir. */
    alanYolu(yol: Yol, deger: unknown, dizi: boolean): void {
        if (!this.metin(yol, deger)) return;
        const gecerli = deger.split('.').every(parca => {
            const ad = dizi && parca.endsWith('[*]') ? parca.slice(0, -3) : parca;
            return ad === '' ? dizi && parca === '[*]' : ALAN_PARCASI.test(ad);
        });
        if (!gecerli) {
            this.hata(yol, dizi
                ? 'Alan yolu nokta ile ayrılmış adlardan oluşur; dizi öğeleri [*] ile seçilir (ör. paketler[*].isler).'
                : 'Alan yolu nokta ile ayrılmış adlardan oluşur (ör. kimlik ya da ust.ad).');
        }
    }

    depoSecimi(yol: Yol, deger: unknown, depolar: readonly string[]): void {
        if (deger === undefined) {
            if (depolar.length > 1) this.hata(yol, 'Birden fazla depo izlenirken dosyanın deposu yazılmalı.');
            return;
        }
        if (!this.metin(yol, deger)) return;
        if (!depolar.some(depo => depo.toLowerCase() === deger.toLowerCase())) {
            this.hata(yol, `"repos" içindeki depolardan biri olmalı.`);
        }
    }
}

const denetleDepolar = (d: Denetci, deger: unknown): string[] =>
    d.metinler(['repos'], deger, (yol, oge) => {
        if (!d.metin(yol, oge)) return false;
        const [, ad] = oge.split('/');
        if (!DEPO.test(oge) || ad === '.' || ad === '..') {
            d.hata(yol, 'GitHub deposu "sahip/ad" biçiminde olmalı.');
            return false;
        }
        return true;
    }, EN_COK_DEPO);

const denetlePano = (d: Denetci, yol: Yol, deger: unknown, depolar: readonly string[]): void => {
    // Alanlar biçime göre değişir; biçim geçersizse yalnız biçim hatası verilir, alanlar tablonunkiyle denetlenir.
    const ham = d.kayit(yol, deger);
    if (!ham) return;
    const bicim = ham.format;
    const tablo = bicim !== 'checklist';
    const pano = d.nesne(yol, deger, tablo
        ? { repo: false, path: true, format: true, columns: bicim === 'table', stateMap: false }
        : { repo: false, path: true, format: true });
    if (!pano) return;
    d.depoSecimi([...yol, 'repo'], pano.repo, depolar);
    if (pano.path !== undefined) d.dosyaYolu([...yol, 'path'], pano.path, ['.md']);
    if (pano.format !== undefined && !d.secenek([...yol, 'format'], pano.format, ['table', 'checklist'] as const)) return;
    if (!tablo) return;
    const sutunlar = pano.columns === undefined ? null
        : d.nesne([...yol, 'columns'], pano.columns, { key: false, title: true, state: false });
    if (sutunlar) {
        // Başlıklar tabloda harfi harfine aranır; aynı başlık iki sütuna verilemez.
        const adlar = new Map<string, string>();
        for (const ad of ['key', 'title', 'state'] as const) {
            const sutun = sutunlar[ad];
            if (sutun === undefined || !d.metin([...yol, 'columns', ad], sutun)) continue;
            const onceki = adlar.get(sutun.trim());
            if (onceki) d.hata([...yol, 'columns', ad], `"${onceki}" ile aynı sütun.`);
            adlar.set(sutun.trim(), ad);
        }
    }
    const durumSutunu = sutunlar?.state !== undefined;
    if (pano.stateMap !== undefined) {
        if (sutunlar && !durumSutunu) d.hata([...yol, 'stateMap'], 'Durum eşlemesi için columns.state yazılmalı.');
        d.durumEslemesi([...yol, 'stateMap'], pano.stateMap);
    } else if (durumSutunu) {
        d.hata([...yol, 'stateMap'], 'columns.state varken durum eşlemesi zorunlu.');
    }
};

const denetleKatalog = (d: Denetci, yol: Yol, deger: unknown, depolar: readonly string[]): void => {
    const katalog = d.nesne(yol, deger, { repo: false, path: true, items: true, fields: true, stateMap: false });
    if (!katalog) return;
    d.depoSecimi([...yol, 'repo'], katalog.repo, depolar);
    if (katalog.path !== undefined) d.dosyaYolu([...yol, 'path'], katalog.path, ['.json']);
    if (katalog.items !== undefined) d.alanYolu([...yol, 'items'], katalog.items, true);
    const alanlar = katalog.fields === undefined ? null
        : d.nesne([...yol, 'fields'], katalog.fields, { key: true, title: true, state: false });
    if (alanlar) {
        for (const ad of ['key', 'title', 'state'] as const) {
            if (alanlar[ad] !== undefined) d.alanYolu([...yol, 'fields', ad], alanlar[ad], false);
        }
    }
    const durumAlani = alanlar?.state !== undefined;
    if (katalog.stateMap !== undefined) {
        if (alanlar && !durumAlani) d.hata([...yol, 'stateMap'], 'Durum eşlemesi için fields.state yazılmalı.');
        d.durumEslemesi([...yol, 'stateMap'], katalog.stateMap);
    } else if (durumAlani) {
        d.hata([...yol, 'stateMap'], 'fields.state varken durum eşlemesi zorunlu.');
    }
};

const denetleAjanKurali = (d: Denetci, yol: Yol, deger: unknown): void => {
    const kural = d.nesne(yol, deger, { branchPrefix: false, trailer: false, botLogin: false, runtime: true });
    if (!kural) return;
    if (kural.branchPrefix === undefined && kural.trailer === undefined && kural.botLogin === undefined) {
        d.hata(yol, 'En az bir eşleyici olmalı: branchPrefix, trailer ya da botLogin.');
    }
    if (kural.branchPrefix !== undefined && d.metin([...yol, 'branchPrefix'], kural.branchPrefix) && /\s/.test(kural.branchPrefix)) {
        d.hata([...yol, 'branchPrefix'], 'Dal öneki boşluk içeremez.');
    }
    if (kural.trailer !== undefined && d.metin([...yol, 'trailer'], kural.trailer) && !TRAILER.test(kural.trailer)) {
        d.hata([...yol, 'trailer'], 'Trailer adı harf, rakam ve tireden oluşur (ör. Claude-Session).');
    }
    if (kural.botLogin !== undefined && d.metin([...yol, 'botLogin'], kural.botLogin) && !BOT.test(kural.botLogin)) {
        d.hata([...yol, 'botLogin'], 'GitHub hesap adı olmalı (ör. ornek-ajan[bot]).');
    }
    if (kural.runtime !== undefined) d.secenek([...yol, 'runtime'], kural.runtime, RUNTIMES);
};

const denetleSinyaller = (d: Denetci, deger: unknown): void => {
    const alanlar = Object.fromEntries(SIGNAL_KINDS.map(tur => [tur, false]));
    const sinyaller = d.nesne(['signals'], deger, alanlar);
    if (!sinyaller) return;
    for (const tur of SIGNAL_KINDS) {
        if (sinyaller[tur] === undefined) continue;
        const esikli = THRESHOLD_SIGNALS.includes(tur);
        const yol = ['signals', tur];
        const ayar = d.nesne(yol, sinyaller[tur], esikli ? { enabled: false, threshold: false } : { enabled: false });
        if (!ayar) continue;
        if (ayar.enabled !== undefined && typeof ayar.enabled !== 'boolean') d.hata([...yol, 'enabled'], 'true ya da false olmalı.');
        if (ayar.threshold !== undefined
            && (typeof ayar.threshold !== 'number' || !Number.isFinite(ayar.threshold) || ayar.threshold <= 0)) {
            d.hata([...yol, 'threshold'], 'Sıfırdan büyük bir sayı olmalı.');
        }
    }
};

/** Profili doğrular; geçerliyse aynı değeri türüyle döner, değilse bütün hataları. */
export const profilDogrula = (deger: unknown): ProfilSonucu => {
    const d = new Denetci();
    const profil = d.nesne([], deger, {
        repos: true, workItemKey: false, states: false, boards: false, catalogs: false, decisions: false,
        agentRules: false, sessionLinks: false, doneRule: false, signals: false,
    });
    if (!profil) return { gecerli: false, hatalar: d.hatalar };

    const depolar = profil.repos === undefined ? [] : denetleDepolar(d, profil.repos);

    if (profil.workItemKey !== undefined) {
        const anahtar = d.nesne(['workItemKey'], profil.workItemKey, { patterns: true, in: true });
        if (anahtar?.patterns !== undefined) {
            d.liste(['workItemKey', 'patterns'], anahtar.patterns)
                ?.forEach((desen, i) => d.desen(['workItemKey', 'patterns', i], desen, true));
        }
        if (anahtar?.in !== undefined) {
            d.metinler(['workItemKey', 'in'], anahtar.in, (yol, yer) => d.secenek(yol, yer, WORK_ITEM_KEY_PLACES));
        }
    }

    if (profil.states !== undefined) {
        const durumlar = d.nesne(['states'], profil.states, { labelPrefix: true, map: true });
        if (durumlar?.labelPrefix !== undefined) d.metin(['states', 'labelPrefix'], durumlar.labelPrefix, 50);
        if (durumlar?.map !== undefined) d.durumEslemesi(['states', 'map'], durumlar.map);
    }

    if (profil.boards !== undefined) {
        const panolar = d.liste(['boards'], profil.boards);
        panolar?.forEach((pano, i) => denetlePano(d, ['boards', i], pano, depolar));
    }

    if (profil.catalogs !== undefined) {
        d.liste(['catalogs'], profil.catalogs)?.forEach((katalog, i) => denetleKatalog(d, ['catalogs', i], katalog, depolar));
    }

    if (profil.decisions !== undefined) {
        const kararlar = d.nesne(['decisions'], profil.decisions, { labels: false, paths: false });
        if (kararlar && kararlar.labels === undefined && kararlar.paths === undefined) {
            d.hata(['decisions'], 'labels ya da paths yazılmalı.');
        }
        if (kararlar?.labels !== undefined) d.metinler(['decisions', 'labels'], kararlar.labels);
        if (kararlar?.paths !== undefined) {
            d.metinler(['decisions', 'paths'], kararlar.paths, (yol, oge) => {
                const once = d.hatalar.length;
                d.dosyaYolu(yol, oge, ['.md']);
                return d.hatalar.length === once;
            });
        }
    }

    if (profil.agentRules !== undefined) {
        d.liste(['agentRules'], profil.agentRules)?.forEach((kural, i) => denetleAjanKurali(d, ['agentRules', i], kural));
    }

    if (profil.sessionLinks !== undefined) {
        const baglar = d.nesne(['sessionLinks'], profil.sessionLinks, { trailers: false, prBodyPatterns: false });
        if (baglar && baglar.trailers === undefined && baglar.prBodyPatterns === undefined) {
            d.hata(['sessionLinks'], 'trailers ya da prBodyPatterns yazılmalı.');
        }
        if (baglar?.trailers !== undefined) {
            d.metinler(['sessionLinks', 'trailers'], baglar.trailers, (yol, oge) => {
                if (!d.metin(yol, oge)) return false;
                if (TRAILER.test(oge)) return true;
                d.hata(yol, 'Trailer adı harf, rakam ve tireden oluşur (ör. Claude-Session).');
                return false;
            });
        }
        if (baglar?.prBodyPatterns !== undefined) {
            d.liste(['sessionLinks', 'prBodyPatterns'], baglar.prBodyPatterns)
                ?.forEach((desen, i) => d.desen(['sessionLinks', 'prBodyPatterns', i], desen, true));
        }
    }

    if (profil.doneRule !== undefined) d.secenek(['doneRule'], profil.doneRule, DONE_RULES);
    if (profil.signals !== undefined) denetleSinyaller(d, profil.signals);

    return d.hatalar.length
        ? { gecerli: false, hatalar: d.hatalar }
        : { gecerli: true, profil: deger as ProjectProfile };
};
