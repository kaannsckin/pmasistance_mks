import { describe, expect, it } from 'vitest';
import { cleanWorkspaceName, DEFAULT_WORKSPACE_NAME, WORKSPACE_NAME_MAX, workspaceLabel } from './branding';

describe('çalışma alanı adı', () => {
    it('ad yoksa nötr varsayılan gösterilir', () => {
        expect(workspaceLabel(undefined)).toBe(`${DEFAULT_WORKSPACE_NAME} çalışma alanı`);
        expect(workspaceLabel({})).toBe('Ekip çalışma alanı');
        expect(workspaceLabel({ branding: { workspaceName: '   ' } })).toBe('Ekip çalışma alanı');
    });

    it('girilen ad "çalışma alanı" ekiyle gösterilir, ek tekrarlanmaz', () => {
        expect(workspaceLabel({ branding: { workspaceName: 'Ürün' } })).toBe('Ürün çalışma alanı');
        expect(workspaceLabel({ branding: { workspaceName: 'Ürün Çalışma Alanı' } })).toBe('Ürün çalışma alanı');
    });

    it('denetim ve yön karakterleri atılır, boşluk sadeleşir, uzunluk sınırlanır', () => {
        expect(cleanWorkspaceName('  A‮B\u0007  C ')).toBe('AB C');
        expect(cleanWorkspaceName('x'.repeat(100))).toHaveLength(WORKSPACE_NAME_MAX);
        expect(cleanWorkspaceName(42 as unknown as string)).toBeUndefined();
    });
});
