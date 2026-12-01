import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { readFileSync, writeFileSync } from 'fs';
import { normalizeWorkspace } from '../../workspace';
import projectFx from '../../../tests/fixtures/gib/project-v79.json';
import wsFx from '../../../tests/fixtures/gib/workspace-v7.json';
import type { Leave, Person, Project } from '../../../types';
import { buildGibModel } from './model';
import { buildGibWorkbook, SHEETS } from './workbook';

const model = () => {
    const ws = normalizeWorkspace({ projects: [projectFx.project as unknown as Project], ...(wsFx.core as object) });
    return buildGibModel(ws.projects[0], { today: new Date(2026, 10, 30), people: ws.people as Person[], leaves: (ws.leaves || []) as Leave[] });
};

const rowText = (ws: ExcelJS.Worksheet, r: number, n: number) => Array.from({ length: n }, (_, i) => {
    const v = ws.getCell(r, i + 1).value;
    return v === null || v === undefined ? '' : typeof v === 'object' && 'richText' in (v as object) ? (v as ExcelJS.CellRichTextValue).richText.map(x => x.text).join('') : String(v);
});

describe('GİB şablonlu Excel dışa aktarımı (v79)', () => {
    it('şablonla aynı sayfa sırası ve tablo başlıkları', async () => {
        const wb = buildGibWorkbook(model());
        const tpl = new ExcelJS.Workbook();
        await tpl.xlsx.load(readFileSync('docs/gib-aralik/sablon_GIB-Aralik-plani.xlsx') as unknown as ArrayBuffer);
        expect(wb.worksheets.map(w => w.name)).toEqual(tpl.worksheets.map(w => w.name));
        expect(wb.worksheets.map(w => w.name)).toEqual([...SHEETS]);
        // düz tablolar ve sabit başlık satırları birebir
        const same: [string, number, number][] = [['Görevler', 1, 29], ['Yük', 1, 6], ['Kaynaklar', 1, 5], ['RC takvimi', 1, 10], ['Plan', 4, 19], ['PoC kalemleri', 4, 17], ['Kontrol', 4, 6], ['İlerleme', 19, 5], ['İlerleme', 10, 5]];
        for (const [name, r, n] of same) expect(rowText(wb.getWorksheet(name)!, r, n), `${name}!${r}`).toEqual(rowText(tpl.getWorksheet(name)!, r, n));
        expect(rowText(wb.getWorksheet('Kaynaklar')!, 1, 10)).toEqual(rowText(tpl.getWorksheet('Kaynaklar')!, 1, 10));
        if (process.env.GIB_XLSX_OUT) writeFileSync(process.env.GIB_XLSX_OUT, Buffer.from(await wb.xlsx.writeBuffer()));
    });
    it('formüllerde kırık başvuru yok, PoC kalemleri 238', () => {
        const wb = buildGibWorkbook(model());
        let formulas = 0;
        wb.eachSheet(ws => ws.eachRow(row => row.eachCell(c => {
            const v = c.value as { formula?: string } | null;
            if (v && typeof v === 'object' && 'formula' in v) { formulas++; expect(v.formula).not.toMatch(/#REF!|undefined|NaN/); }
        })));
        expect(formulas).toBeGreaterThan(2000);
        expect(wb.getWorksheet('PoC kalemleri')!.getCell(242, 1).value).toBeTruthy();
        expect(wb.getWorksheet('PoC kalemleri')!.getCell(243, 1).value).toBeFalsy();
    });
});
