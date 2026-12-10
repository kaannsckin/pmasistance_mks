import { describe, expect, it } from 'vitest';
import { projectDot, SIDEBAR_PROJECT_LIMIT, sidebarProjects, SidebarProject } from './ModernSidebar';

const mk = (n: number): SidebarProject[] => Array.from({ length: n }, (_, i) => ({
    id: `p${i}`, name: `Proje ${String(i).padStart(2, '0')}`, openTasks: 0,
    rag: i === 20 ? 'red' : i === 15 ? 'amber' : 'green',
}));

describe('sidebarProjects', () => {
    it('az projede hepsini olduğu gibi döndürür', () => {
        expect(sidebarProjects(mk(5), null)).toHaveLength(5);
    });
    it('çok projede sınırlar; kırmızı ve sarı başa gelir', () => {
        const out = sidebarProjects(mk(35), null);
        expect(out).toHaveLength(SIDEBAR_PROJECT_LIMIT);
        expect(out[0].id).toBe('p20');
        expect(out[1].id).toBe('p15');
    });
    it('açık proje listede yoksa her zaman eklenir', () => {
        const out = sidebarProjects(mk(35), 'p33');
        expect(out).toHaveLength(SIDEBAR_PROJECT_LIMIT);
        expect(out[0].id).toBe('p33');
    });
    it('hesaplanan sağlık verilmişse sıra ve renk ona dayanır; elle verilen durum yok sayılır (UI-AKS-01)', () => {
        const list = mk(35).map((p, i) => ({ ...p, health: i === 3 ? 'bad' as const : i === 7 ? 'warn' as const : i === 9 ? 'none' as const : 'good' as const }));
        const out = sidebarProjects(list, null);
        expect(out.slice(0, 3).map(p => p.id)).toEqual(['p3', 'p7', 'p9']);
        expect(projectDot({ rag: 'green', health: 'bad' })).toBe('var(--m-bad)');
        expect(projectDot({ rag: 'red', health: 'none' })).toBeUndefined();
        expect(projectDot({ rag: 'amber' })).toBe('var(--m-warn)');
    });
});
