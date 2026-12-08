import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { PLAN_DAY, demoWorkspace } from '../../../tests/fixtures/rc-plan/scenario';
import { buildPocPlanModel } from './model';
import { buildPocPlanWorkbook, SHEETS } from './workbook';

const headings = (ws: ExcelJS.Worksheet, r: number, n: number) =>
    Array.from({ length: n }, (_, i) => ws.getCell(r, i + 1).text);

describe('RC plan Excel şablonu', () => {
    it('boş şablon üretim çıktısıyla aynı sayfa sırasını ve tablo başlıklarını taşır', async () => {
        const wb = buildPocPlanWorkbook(buildPocPlanModel(demoWorkspace().projects[0], { today: PLAN_DAY }));
        const template = new ExcelJS.Workbook();
        await template.xlsx.load(readFileSync('tests/fixtures/rc-plan/template.xlsx') as unknown as ArrayBuffer);
        expect(wb.worksheets.map(w => w.name)).toEqual([...SHEETS]);
        expect(template.worksheets.map(w => w.name)).toEqual([...SHEETS]);
        const rows: [string, number, number][] = [['Görevler', 1, 29], ['Yük', 1, 6], ['Kaynaklar', 1, 5], ['RC takvimi', 1, 10], ['Plan', 4, 19], ['PoC kalemleri', 4, 17], ['Kontrol', 4, 6]];
        for (const [name, row, width] of rows) {
            expect(headings(wb.getWorksheet(name)!, row, width), name).toEqual(headings(template.getWorksheet(name)!, row, width));
        }
        expect(template.getWorksheet('Görevler')!.getCell('A2').value).toBeNull();
        expect(template.getWorksheet('Kaynaklar')!.getCell('A2').value).toBeNull();
        expect(template.getWorksheet('PoC kalemleri')!.getCell('A5').value).toBeNull();
    });

    it('dolu plan formülleri geçerli başvurular kullanır', () => {
        const wb = buildPocPlanWorkbook(buildPocPlanModel(demoWorkspace().projects[0], { today: PLAN_DAY }));
        let formulas = 0;
        wb.eachSheet(sheet => sheet.eachRow(row => row.eachCell(cell => {
            const value = cell.value;
            if (!value || typeof value !== 'object' || !('formula' in value)) return;
            formulas++;
            expect(value.formula).not.toMatch(/#REF!|undefined|NaN/);
        })));
        expect(formulas).toBeGreaterThan(50);
    });
});
