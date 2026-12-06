import type { Project, WorkspaceData } from '../../../types';

/** RC plan şablonu RC (adlı sprint) takvimi ister: en az bir sprint adı RCn biçiminde */
export const gibTemplateApplicable = (project: Pick<Project, 'settings'>): boolean =>
    Object.values(project.settings?.sprintNames || {}).some(n => /^RC\d+$/i.test((n || '').trim()));

/**
 * "Excel'e aktar (RC plan şablonu)": modeli kurar, ExcelJS'i ihtiyaç anında yükler ve dosyayı indirir.
 * ExcelJS ana pakete girmesin diye dinamik içe aktarılır.
 */
export const downloadGibWorkbook = async (project: Project, ws: Pick<WorkspaceData, 'people' | 'leaves'>, today = new Date()): Promise<string> => {
    const [{ buildGibModel }, { gibWorkbookBuffer, gibExportFileName }] = await Promise.all([import('./model'), import('./workbook')]);
    const model = buildGibModel(project, { today, people: ws.people, leaves: ws.leaves || [] });
    const bytes = await gibWorkbookBuffer(model);
    const name = gibExportFileName(project.name, today);
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return name;
};
