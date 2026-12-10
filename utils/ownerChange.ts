import { WorkspaceData } from '../types';
import { appendAudit } from './audit';

/**
 * Proje sahipliği değişikliğinin geri alınması (UI-KRC-13). Proje hâlâ yeni sahibindeyse
 * önceki sahibe döner ve denetim kaydına yazılır; arada sahip yeniden değiştiyse ya da
 * proje silindiyse geri alınmaz (null).
 */
export const revertOwnerChange = (projectId: string, previous: string | undefined, next: string | undefined) =>
    (ws: WorkspaceData): WorkspaceData | null => {
        const project = ws.projects.find(p => p.id === projectId);
        if (!project || (project.pmPersonId || undefined) !== (next || undefined)) return null;
        const person = previous ? ws.people.find(p => p.id === previous) : undefined;
        const name = previous ? (person ? `${person.firstName} ${person.lastName}`.trim() : previous) : 'boş';
        const reverted = {
            ...ws,
            projects: ws.projects.map(p => (p.id === projectId ? { ...p, pmPersonId: previous, updatedAt: new Date().toISOString() } : p)),
        };
        return appendAudit(reverted, 'project.owner', `"${project.name}" sahiplik değişikliği geri alındı; sahibi: ${name}`, projectId);
    };
