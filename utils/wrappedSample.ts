import { Person, Project } from '../types';
import { isWorkday } from './planning/workdays';
import { WrappedRow } from './wrapped';

/**
 * Wrapped önizlemesi için örnek worklog'lar (Jira bağlı değilken ya da yılın
 * kaydı yokken). Tohumlu, her çağrıda aynı sonucu verir; ekranda "örnek veri"
 * olarak işaretlenir, hiçbir yere kaydedilmez.
 */

const mulberry32 = (seed: number) => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const COMMENTS = [
    'Kod incelemesi ve düzeltme', 'Test senaryoları yazıldı', 'Müşteri toplantısı', 'Hata analizi', 'Performans iyileştirme',
    'Düzeltme ve birim testi', 'Analiz dokümanı güncellendi', 'Kod incelemesi', 'Entegrasyon testi', 'Hata düzeltme', 'Sürüm hazırlığı',
    'Refactoring', 'Toplantı ve planlama', 'Log analizi', 'Veritabanı göçü',
];

/** Kişi alışkanlıkları: başlangıç saati aralığı, hafta sonu olasılığı, odak */
const HABITS = [
    { from: 20, to: 23, weekend: 0.12, focus: 0.35 }, // gece kuşu
    { from: 6, to: 8, weekend: 0.02, focus: 0.2 }, // erkenci
    { from: 9, to: 17, weekend: 0.01, focus: 0.6 }, // tek göreve odaklı
    { from: 9, to: 18, weekend: 0.08, focus: 0.05 }, // gezgin
    { from: 8, to: 17, weekend: 0, focus: 0.25 },
    { from: 10, to: 19, weekend: 0.03, focus: 0.3 },
];

const pad = (n: number) => String(n).padStart(2, '0');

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
        const pool = Array.from({ length: habit.focus < 0.1 ? 45 : 14 }, () => pick(issues));
        for (const d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
            const date = `${year}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            if (date > today) break;
            if (!isWorkday(d) ? rand() > habit.weekend : rand() < 0.07) continue; // izin, hasta, toplantı günü
            const count = 1 + Math.floor(rand() * 3);
            let left = isWorkday(d) ? 6 + Math.round(rand() * 4) / 2 : 2 + Math.round(rand() * 4) / 2;
            for (let i = 0; i < count && left > 0; i++) {
                const hours = i === count - 1 ? left : Math.max(0.5, Math.round(rand() * left * 2) / 2);
                left -= hours;
                const issue = rand() < habit.focus ? favourite : pick(pool);
                const hour = habit.from + Math.floor(rand() * (habit.to - habit.from + 1));
                rows.push({
                    issueKey: issue.key, summary: issue.summary, projectId: issue.projectId, author, authorEmail: email, date,
                    started: `${date}T${pad(hour)}:${pad(Math.floor(rand() * 4) * 15)}:00.000+03:00`, hours, comment: rand() < 0.6 ? pick(COMMENTS) : undefined,
                });
            }
        }
    });
    return rows;
};
