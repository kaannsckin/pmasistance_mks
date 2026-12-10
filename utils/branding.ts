import { WorkspaceData } from '../types';

/** Çalışma alanı adının en çok uzunluğu (sol üstte tek satıra sığar) */
export const WORKSPACE_NAME_MAX = 32;
export const DEFAULT_WORKSPACE_NAME = 'Ekip';
const SUFFIX = 'çalışma alanı';

/**
 * Girilen adı temizler: denetim karakterleri ve fazla boşluk atılır, kullanıcı eki
 * kendisi yazdıysa ("X çalışma alanı") tekrarlanmasın diye kaldırılır, uzunluk sınırlanır.
 * Boş sonuç undefined döner (varsayılan ad kullanılır).
 */
export const cleanWorkspaceName = (input: string | undefined | null): string | undefined => {
    if (typeof input !== 'string') return undefined;
    // eslint-disable-next-line no-control-regex
    let name = input.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim();
    const lower = name.toLocaleLowerCase('tr-TR');
    if (lower.endsWith(SUFFIX)) name = name.slice(0, name.length - SUFFIX.length).trim();
    name = [...name].slice(0, WORKSPACE_NAME_MAX).join('').trim();
    return name || undefined;
};

/** Sol üstteki alt yazı: "<ad> çalışma alanı" */
export const workspaceLabel = (ws: Pick<WorkspaceData, 'branding'> | null | undefined): string =>
    `${cleanWorkspaceName(ws?.branding?.workspaceName) || DEFAULT_WORKSPACE_NAME} ${SUFFIX}`;
