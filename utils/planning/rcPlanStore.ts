/**
 * RC planı (haftalık plan): Excel'de elle ayarlanan haftalık yük, test atamaları, kişi
 * kapasite/müsaitlikleri, görev bilgileri ve PoC kalemleri projede saklanır.
 *
 * Görevlerin canlı durumu (Jira durumu, ilerleme) görevlerden okunur; plan (kim, hangi
 * hafta, kaç gün) burada durur. Haftalık takvimin o haftaki hâli anlık görüntü olarak
 * (`snapshots`) saklanır.
 */

/** [test no, alan, önem, ağırlık, PoC sonucu, Jira, değerlendirme dışı, başlık] */
export type RcPlanPocItem = [string, string, string, number, string, string | null, boolean, string];

export interface RcPlanPerson {
    name: string;
    team: string;
    role: string;
    /** Haftalık kapasite (gün) */
    weeklyDays: number;
    jiraUser?: string;
    /** Hafta kodu (RC3, RC4 … TEST) → müsaitlik (0–1) */
    availability: Record<string, number>;
}

export interface RcPlanLoad { person: string; team: string; week: string; kind: string; ref: string; days: number }

export interface RcPlanTest { key: string; week: string; testedRc?: string; tester: string; days: number; status?: string }

export interface RcPlanTaskMeta {
    type?: string;
    team?: string;
    group?: string;
    epic?: string;
    boardStatus?: string;
    boardRc?: string;
    jiraRc?: string;
    reviewer?: string;
    effortSource?: string;
    source?: string;
    /** %87,2 hedef kapsamında */
    scope?: boolean;
    note?: string;
    /** İçe aktarma anındaki durum (Durum / Jira durumu); uygulamadaki son durum değişikliği daha eskiyse kullanılır */
    status?: string;
    jiraStatus?: string;
}

/** Haftalık takvim hücresi (anlık görüntü için düz metin + biçim) */
export type RcCellStyle = null | 'b' | 'red' | 'gray' | 'act';
export interface RcSnapshotCell { week: string; lines: [string, RcCellStyle][]; load: number; cap: number; fill: string | null }
export interface RcSnapshotRow { person: string; team: string; role: string; cells: RcSnapshotCell[] }
export interface RcPlanSnapshot {
    id: string;
    /** Anlık görüntünün ait olduğu hafta (RC3 …) */
    week: string;
    takenAt: string;
    takenBy?: string;
    note?: string;
    pocScore: number;
    weeks: string[];
    rows: RcSnapshotRow[];
}

export interface RcPlan {
    /** İçe aktarılan dosyanın adı */
    source: string;
    importedAt: string;
    target: number;
    /** Final test haftasının kapasite çarpanı (1 Ocak tatili → 0,8) */
    testWeekFactor?: number;
    people: RcPlanPerson[];
    loads: RcPlanLoad[];
    tests: RcPlanTest[];
    tasks: Record<string, RcPlanTaskMeta>;
    poc: RcPlanPocItem[];
    snapshots?: RcPlanSnapshot[];
    /** Son "Haftayı bitir"de Jira'dan okunan etiketler (anahtar → etiketler); sonrakinde "yeni eklenen etiket" bununla karşılaştırılır */
    jiraLabels?: Record<string, string[]>;
    /**
     * Jira'da RC etiketi değişmeden yanına başka bir etiket eklendiği için bir sonraki RC'ye
     * sarktığı varsayılan kayıtlar (anahtar → varsayılan bitiş RC'si). Jira'ya o RC etiketi
     * eklenene dek sonraki geçişlerde "planı değişti" sayılmaz.
     */
    spills?: Record<string, string>;
    /** Bitirilen haftalar (en yenisi sonda) */
    transitions?: RcPlanTransitionLog[];
    /**
     * Haftayı bitir akışıyla başlatılan hafta (RC4 …): takvimde "bu hafta" budur. Yoksa
     * bugünün tarihi belirler. Tarih ilerleyip hafta bitirilmediyse ekran hatırlatır.
     */
    activeWeek?: string;
    /** Biten haftaların raporları (en yenisi sonda) */
    reports?: RcWeekReport[];
}

/** Haftayı bitir akışının raporu: biten haftanın son durumu */
export interface RcWeekReportRow { key: string; summary: string; assignee: string; status: string; rc: string; note?: string }
export interface RcWeekReport {
    id: string;
    /** Biten hafta (RC3) ve başlatılan hafta (RC4) */
    week: string;
    next: string;
    at: string;
    by?: string;
    /** Biten haftanın işleri (geçen hafta ya da öncesinde başlayıp bitmesi gereken) */
    planned: number;
    /** Sonuç → kayıtlar: closed, testing, resolved, carried, replanned, pool */
    groups: Record<string, RcWeekReportRow[]>;
    /** Test filtresinden plana eklenen yeni kayıtlar */
    added: RcWeekReportRow[];
    /** Test filtresindeki plan kayıtlarının sayısı (testing, closed, resolved, open) */
    tests: Record<string, number>;
    /** Yeni haftanın yük / kapasitesi (kişi başına) */
    nextLoad: { person: string; team: string; load: number; cap: number }[];
    /** Elle düzeltilen kayıt sayısı (Jira'dan farklı karar) */
    edited: number;
    note?: string;
}

export const MAX_RC_REPORTS = 26;

/** Bitirilen haftanın özeti (RC3 bitti → RC4 başladı) */
export interface RcPlanTransitionLog {
    from: string;
    to: string;
    at: string;
    by?: string;
    /** Sonuç → kayıt sayısı (closed, testing, resolved, carried, replanned, pool, added, edited) */
    counts: Record<string, number>;
}

export const MAX_RC_TRANSITIONS = 26;

export const MAX_RC_SNAPSHOTS = 26;

export const addSnapshot = (plan: RcPlan, snap: RcPlanSnapshot): RcPlan => {
    const rest = (plan.snapshots || []).filter(s => s.week !== snap.week);
    return { ...plan, snapshots: [...rest, snap].sort((a, b) => a.takenAt.localeCompare(b.takenAt)).slice(-MAX_RC_SNAPSHOTS) };
};
