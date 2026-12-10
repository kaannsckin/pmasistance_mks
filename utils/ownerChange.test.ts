import { describe, expect, it } from 'vitest';
import { Person } from '../types';
import { revertOwnerChange } from './ownerChange';
import { createEmptyWorkspace, createProject } from './workspace';

const person = (id: string, firstName: string, lastName: string) => ({ id, firstName, lastName } as unknown as Person);
const ws = (owner: string | undefined) => {
    const w = createEmptyWorkspace();
    const p = createProject('PUSULA'); p.id = 'p1'; p.pmPersonId = owner;
    return { ...w, projects: [p], people: [person('burak', 'Burak', 'Demir'), person('elif', 'Elif', 'Yılmaz')] };
};

describe('sahiplik değişikliğini geri alma (UI-KRC-13)', () => {
    it('proje hâlâ yeni sahibindeyse önceki sahibe döner ve denetime yazılır', () => {
        const out = revertOwnerChange('p1', 'burak', 'elif')(ws('elif'))!;
        expect(out.projects[0].pmPersonId).toBe('burak');
        expect(out.auditLog?.[0]).toMatchObject({ action: 'project.owner', projectId: 'p1' });
        expect(out.auditLog?.[0].summary).toMatch(/geri alındı.*Burak Demir/);
    });
    it('sahipsiz bırakılan proje sahibine döner', () => {
        expect(revertOwnerChange('p1', 'burak', undefined)(ws(undefined))!.projects[0].pmPersonId).toBe('burak');
    });
    it('arada sahip yeniden değiştiyse ya da proje yoksa geri alınmaz', () => {
        expect(revertOwnerChange('p1', 'burak', 'elif')(ws('burak'))).toBeNull();
        expect(revertOwnerChange('yok', 'burak', 'elif')(ws('elif'))).toBeNull();
    });
});
