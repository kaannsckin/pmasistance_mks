import { Person, Project } from '../types';
import { isWorkday } from './planning/workdays';
import { WrappedRow } from './wrapped';

/**
 * Wrapped önizlemesi için örnek worklog'lar (Jira bağlı değilken ya da yılın
 * kaydı yokken). Tohumlu, her çağrıda aynı sonucu verir; ekranda "örnek veri"
 * olarak işaretlenir, hiçbir yere kaydedilmez. Gerçek ekiplere benzer: herkes
 * hafta içi 08–17 arası çalışır; farklılık kaydı girme alışkanlığındadır.
 */

const mulberry32 = (seed: number) => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const SHORT = ['Test', 'Toplantı', 'Düzeltme', 'Kod incelemesi', 'Hata analizi', 'Test', 'Toplantı', 'Düzeltme', 'Refactoring', 'Entegrasyon testi', 'Sürüm hazırlığı', 'Log analizi'];
const LONG = [
    'Oturum zaman aşımı hatasının kök nedeni incelendi; token yenileme akışındaki yarış durumu düzeltildi ve birim testleri eklendi.',
    'Rapor servisindeki yavaş sorgular profillendi, iki indeks eklendi; ortalama yanıt süresi 4 saniyeden 600 milisaniyeye indi.',
    'Müşteri toplantısında yetki matrisi gereksinimleri netleştirildi, açık sorular analiz dokümanına işlendi.',
    'Kod incelemesi yapıldı: hata yönetimi, loglama ve isimlendirme için yorumlar bırakıldı, düzeltmeler doğrulandı.',
];

type Lag = 'same' | 'friday' | 'monthEnd' | 'late' | 'mixed';
/**
 * Kişi alışkanlıkları: giriş zamanı, günlük parça, notlar, boş gün olasılığı,
 * dakika hassasiyeti, fazla mesai, günlük saat ve ekibe katılış (ay, gün)
 */
const HABITS: { lag: Lag; pieces: [number, number]; comment: number; long: boolean; skip: number; minutes: boolean; long8: number; advance: number; day: number; join: [number, number] }[] = [
    { lag: 'same', pieces: [3, 5], comment: 0.9, long: true, skip: 0.02, minutes: false, long8: 0, advance: 0, day: 8, join: [0, 1] },
    { lag: 'friday', pieces: [1, 1], comment: 0.2, long: false, skip: 0.03, minutes: false, long8: 0, advance: 0, day: 8, join: [0, 1] },
    { lag: 'monthEnd', pieces: [2, 3], comment: 0.05, long: false, skip: 0.04, minutes: false, long8: 0.05, advance: 0, day: 8, join: [2, 16] },
    { lag: 'late', pieces: [1, 2], comment: 0.5, long: false, skip: 0.05, minutes: true, long8: 0, advance: 0, day: 6, join: [0, 1] },
    { lag: 'mixed', pieces: [2, 4], comment: 0.4, long: false, skip: 0.16, minutes: false, long8: 0.05, advance: 0, day: 8, join: [0, 1] },
    { lag: 'same', pieces: [1, 2], comment: 0.6, long: false, skip: 0.02, minutes: false, long8: 0.3, advance: 0.15, day: 8, join: [5, 1] },
];

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const sampleWrappedRows = (projects: Project[], people: Person[], year: number, today: string): WrappedRow[] => {
    const rand = mulberry32(year * 7919);
    const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
    const issues = projects.flatMap(p => p.tasks.map((t, i) => ({ key: t.jiraId?.trim().toUpperCase() || `ORN-${i + 1}`, summary: t.name, projectId: p.id }))).slice(0, 80);
    if (!issues.length) for (let i = 1; i <= 24; i++) issues.push({ key: `ORN-${i}`, summary: `Örnek görev ${i}`, projectId: '' });
    const team = (people.length ? people : [{ id: 'x', firstName: 'Örnek', lastName: 'Kişi', email: 'ornek@ornek' } as Person]).slice(0, 6);
    const rows: WrappedRow[] = [];
    team.forEach((person, index) => {
        const habit = HABITS[index % HABITS.length];
        const author = `${person.firstName} ${person.lastName}`.trim();
        const email = person.email?.trim().toLowerCase() || `ornek${index}@ornek`;
        const favourite = issues[(index * 7) % issues.length];
        const pool = Array.from({ length: 8 + index * 4 }, () => pick(issues));
        /** Kaydın girildiği gün (bugünü geçmez) */
        const enteredOn = (date: Date): Date => {
            const d = new Date(date);
            const mode = habit.lag === 'mixed' ? pick<Lag>(['same', 'same', 'friday', 'late']) : habit.lag;
            if (habit.advance && rand() < habit.advance) d.setDate(d.getDate() - 1);
            else if (mode === 'friday') d.setDate(d.getDate() + (5 - ((d.getDay() + 6) % 7) - 1));
            else if (mode === 'monthEnd') d.setMonth(d.getMonth() + 1, 0);
            else if (mode === 'late') d.setDate(d.getDate() + 3 + Math.floor(rand() * 20));
            const max = new Date(`${today}T00:00:00`);
            return d > max ? max : d;
        };
        for (const d = new Date(year, habit.join[0], habit.join[1]); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
            const date = dayOf(d);
            if (date > today) break;
            if (!isWorkday(d) || rand() < habit.skip) continue;
            const count = habit.pieces[0] + Math.floor(rand() * (habit.pieces[1] - habit.pieces[0] + 1));
            let left = rand() < habit.long8 ? 9.5 + Math.round(rand() * 3) / 2 : habit.day;
            let clock = 8 * 60;
            const entered = enteredOn(d);
            for (let i = 0; i < count && left > 0; i++) {
                let hours = i === count - 1 ? left : Math.max(0.5, Math.round(rand() * (left / (count - i)) * 2 * 2) / 2);
                if (habit.minutes && i < count - 1) hours = Math.max(0.25, Math.round(hours * 60 - 7 + rand() * 14) / 60);
                hours = Math.min(hours, left);
                left -= hours;
                const issue = rand() < 0.35 ? favourite : pick(pool);
                const comment = rand() < habit.comment ? (habit.long ? pick(LONG) : pick(SHORT)) : undefined;
                rows.push({
                    issueKey: issue.key, summary: issue.summary, projectId: issue.projectId, author, authorEmail: email, date, hours, comment,
                    started: `${date}T${pad(Math.floor(clock / 60))}:${pad(clock % 60)}:00.000+03:00`,
                    created: `${dayOf(entered)}T${pad(16 + Math.floor(rand() * 2))}:${pad(Math.floor(rand() * 60))}:00.000+03:00`,
                });
                clock += Math.round(hours * 60);
            }
        }
    });
    return rows;
};
