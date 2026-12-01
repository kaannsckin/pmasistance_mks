/**
 * GİB Aralık planı — şablonlu Excel (docs/gib-aralik/sablon_GIB-Aralik-plani.xlsx).
 *
 * Sayfa sırası, başlıklar, renkler, formüller, koşullu biçimler, outline gruplama,
 * zengin metin ve dondurulmuş bölmeler referans üreteçle (generator_build_xlsx.py)
 * aynıdır; veri `buildGibModel` ile uygulamadaki güncel projeden gelir.
 * Tarayıcıda ve Node'da çalışır (ExcelJS).
 */
import ExcelJS from 'exceljs';
import { GibModel, GTask, MONTHS, TEAMS, trDate } from './model';

type WS = ExcelJS.Worksheet;
type Font = Partial<ExcelJS.Font>;

const FONT = 'Arial';
const argb = (c: string) => ({ argb: `FF${c}` });
const F = (o: { size?: number; bold?: boolean; italic?: boolean; color?: string } = {}): Font => ({
    name: FONT, size: o.size ?? 9, ...(o.bold ? { bold: true } : {}), ...(o.italic ? { italic: true } : {}), ...(o.color ? { color: argb(o.color) } : {}),
});
const fill = (c: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: argb(c), bgColor: argb(c) });
const cfFill = (c: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', bgColor: argb(c) });
const BORDER: Partial<ExcelJS.Borders> = { bottom: { style: 'thin', color: argb('D9D9D9') } };
const HDR_FILL = fill('1F3864');
const HDR_FONT = F({ bold: true, color: 'FFFFFF' });
const CL = (n: number): string => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
/** ExcelJS tarihleri UTC yazar; yerel gün kaymasın */
const xd = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fm = (f: string) => ({ formula: f.startsWith('=') ? f.slice(1) : f });
type V = string | number | boolean | Date | null | undefined | { formula: string } | { richText: ExcelJS.RichText[] };
const setV = (ws: WS, r: number, c: number, v: V) => {
    const cell = ws.getCell(r, c);
    if (v instanceof Date) cell.value = xd(v);
    else if (typeof v === 'string' && v.startsWith('=')) cell.value = fm(v);
    else cell.value = (v ?? null) as ExcelJS.CellValue;
    return cell;
};
const header = (ws: WS, row: number, cols: string[], widths?: number[]) => {
    cols.forEach((h, i) => {
        const c = setV(ws, row, i + 1, h); c.font = HDR_FONT; c.fill = HDR_FILL;
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    widths?.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
};
const cf = (ws: WS, ref: string, rules: [string, string][]) => {
    ws.addConditionalFormatting({
        ref,
        rules: rules.map(([formula, color], i) => ({ type: 'expression', priority: i + 1, formulae: [formula], style: { fill: cfFill(color) }, stopIfTrue: true } as ExcelJS.ConditionalFormattingRule)),
    });
};

const TEAM_LABEL: Record<string, string> = { EMS: 'EMS takımı', İstemci: 'İstemci takımı', Destek: 'Destek (test) takımı', Genel: 'Genel / takımı belirsiz', DSS: 'DSS takımı' };
const COL: Record<string, [string, string]> = { EMS: ['2E75B6', '9DC3E6'], İstemci: ['548235', 'A9D18E'], Destek: ['C55A11', 'F4B183'], Genel: ['7030A0', 'C9B3E3'], DSS: ['1F8E8E', '9FD6D6'] };

export const SHEETS = ['Özet', 'İlerleme', 'Kapsam', 'Plan', 'Haftalık takvim', 'Test', 'Kişi yükü', 'Kontrol', 'PoC kalemleri', 'Görevler', 'Yük', 'Kaynaklar', 'RC takvimi'] as const;

export const buildGibWorkbook = (m: GibModel): ExcelJS.Workbook => {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'PlanAsistan';
    wb.created = new Date();
    wb.calcProperties.fullCalcOnLoad = true;
    const S = Object.fromEntries(SHEETS.map(n => [n, wb.addWorksheet(n)])) as Record<typeof SHEETS[number], WS>;

    const { W, weeks, tasks, tests, load, resources: res } = m;
    const WI = new Map(W.map((w, i) => [w, i] as const));
    const wk = (w: string) => weeks[WI.get(w)!];
    const MON = (w: string) => wk(w).mon;
    const CUR = m.cur, curI = WI.get(CUR)!;
    const PREV = curI > 0 ? W[curI - 1] : CUR;
    const devW = W.slice(0, -1);
    const LW = W.slice(curI); // bu haftadan itibaren
    const today = m.today;
    const wlabel = (w: string) => w === 'TEST' ? 'Final test' : w === CUR ? `${w} · bu hafta` : w;
    const AV = (p: string, w: string) => m.avail.get(`${p}|${w}`) ?? 1;
    const isTeam = (t: string) => (TEAMS as readonly string[]).includes(t);
    const teamsUsed = [...TEAMS, ...new Set(tasks.map(t => t.team).filter(t => !isTeam(t)))];
    const teamColor = (t: string) => COL[t] || ['7F7F7F', 'D9D9D9'];
    const teamLabel = (t: string) => TEAM_LABEL[t] || `${t} takımı`;
    const relRange = (w: string) => [wk(w).relFrom!, wk(w).relTo!] as const;
    const TESTW = W.slice(1); // test haftaları (RC2 … TEST)
    const resIdx = new Map(res.map((r, i) => [r[0], i] as const));
    // Müsaitlik sütunu: Kaynaklar F… (bu haftadan itibaren)
    const WCOL = new Map(LW.map((w, i) => [w, CL(6 + i)] as const));

    // ================= RC takvimi =================
    {
        const ws = S['RC takvimi'];
        header(ws, 1, ['Hafta kodu', 'Ad', 'Geliştirme başlangıç', 'Geliştirme bitiş', 'Yayın başlangıç (Cuma)', 'Yayın bitiş (Pazar)', 'Test başlangıç (Pazartesi kurulum)', 'Test bitiş', 'Kapasite çarpanı', 'Not'], [11, 16, 14, 14, 14, 14, 16, 12, 11, 50]);
        weeks.forEach((w, k) => {
            const i = k + 2;
            setV(ws, i, 1, w.code); setV(ws, i, 2, wlabel(w.code));
            setV(ws, i, 3, w.mon); setV(ws, i, 4, w.fri);
            if (w.code !== 'TEST') { setV(ws, i, 5, w.relFrom); setV(ws, i, 6, w.relTo); setV(ws, i, 7, w.testFrom); setV(ws, i, 8, w.testTo); }
            setV(ws, i, 9, w.factor);
            setV(ws, i, 10, w.note);
            for (let c = 3; c <= 8; c++) ws.getCell(i, c).numFmt = 'dd.mm.yyyy';
            for (let c = 1; c <= 10; c++) ws.getCell(i, c).font = c === 9 ? F({ color: '0000FF' }) : F();
        });
        setV(ws, weeks.length + 3, 1, 'Mavi değerler girdi: kapasite çarpanı Kişi yükü ve Özet doluluk formüllerini besler.').font = F({ italic: true, color: '808080' });
    }
    const CAL_ROW = (w: string) => 2 + WI.get(w)!;
    const CAL_LAST = 1 + devW.length; // RC1..RC6 satırları

    // ================= Kaynaklar =================
    const RES_N = res.length + 1;
    {
        const ws = S['Kaynaklar'];
        header(ws, 1, ['Kişi', 'Takım', 'Rol', 'Haftalık kapasite (g)', 'Jira kullanıcısı'], [24, 10, 30, 14, 18]);
        res.forEach((r, k) => r.forEach((v, j) => { setV(ws, k + 2, j + 1, v).font = j === 3 ? F({ color: '0000FF' }) : F(); }));
        LW.forEach((w, k) => {
            const j = 6 + k;
            const c = setV(ws, 1, j, `Müsaitlik ${w === 'TEST' ? 'Final' : w}`); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = { horizontal: 'center', wrapText: true };
            ws.getColumn(j).width = 11;
            res.forEach((r, i) => {
                const v = AV(r[0], w);
                const cell = setV(ws, i + 2, j, v); cell.numFmt = '0%'; cell.font = F({ color: '0000FF' }); if (v < 1) cell.fill = fill('FFC7CE');
            });
        });
        const off = [...m.avail.entries()].filter(([, v]) => v < 1).map(([k]) => k.replace('|', ' ')).join(', ');
        setV(ws, RES_N + 2, 1, `Haftalık kapasite = 5 g × projedeki katılım oranı (yarı zamanlı 2,5 g; test ekibi katılımı uygulamadan). Müsaitlik: izinler (${off || 'yok'}). Mavi hücreler düzenlenebilir.`).font = F({ italic: true, color: '808080' });
    }

    // ================= Görevler =================
    const TEAM_ORDER = (t: string) => { const i = teamsUsed.indexOf(t); return i < 0 ? 99 : i; };
    const rcOrd = (rc: string) => WI.has(rc) ? WI.get(rc)! : rc === 'Havuz' ? 99 : 98;
    const orderKey = (a: GTask, b: GTask) => TEAM_ORDER(a.team) - TEAM_ORDER(b.team) || rcOrd(a.rc) - rcOrd(b.rc) || a.key.localeCompare(b.key);
    const TROW = new Map<string, number>();
    const TN = tasks.length + 1;
    {
        const ws = S['Görevler'];
        const TCOLS = ['Jira', 'İş', 'Tür', 'Takım', 'Sorumlu', 'Grup (board etiketi)', 'Epic', 'RC (bitiş)', 'Başlangıç RC', 'Başlangıç', 'Bitiş', 'Efor (g)', 'Kalan (g)', 'Tamamlanma %', 'Durum', 'Jira durumu', 'Board durumu', 'Jira RC', 'Board RC', 'Test haftası', 'Test sorumlusu', 'Test eforu (g)', 'Efor kaynağı', 'Kaynak dosya', 'İnceleyen', 'Not', 'RC sırası', 'Hedef kapsam (%87,2)', 'PoC karşılanma'];
        header(ws, 1, TCOLS, [11, 46, 8, 9, 20, 24, 30, 9, 9, 11, 11, 8, 8, 9, 13, 12, 12, 8, 8, 9, 20, 8, 26, 12, 14, 60, 9, 10, 10]);
        [...tasks].sort(orderKey).forEach((t, k) => {
            const i = k + 2; TROW.set(t.key, i);
            const vals: V[] = [t.key, t.summary, t.type, t.team, t.assignee, t.group, t.epic, t.rc, t.startRc, t.start, t.end, t.effort, t.remaining, t.pct / 100, t.status, t.jiraStatus,
                t.boardStatus, t.jiraRc, t.boardRc, t.testWeek, t.tester, t.testEff || null, t.effortSrc, t.src, t.reviewer, t.notes.join('; ')];
            vals.forEach((v, j) => { setV(ws, i, j + 1, v).font = F(); });
            ws.getCell(i, 10).numFmt = ws.getCell(i, 11).numFmt = 'dd.mm.yyyy';
            ws.getCell(i, 14).numFmt = '0%';
            setV(ws, i, 27, `=IFERROR(MATCH(H${i},'RC takvimi'!$A$2:$A$${CAL_LAST},0),99)`).font = F();
            setV(ws, i, 28, t.scope ? 'Evet' : 'Hayır').font = F({ color: '0000FF' });
            const c = setV(ws, i, 29, `=IF(OR(O${i}="Mutabık – kapatıldı",P${i}="Closed"),İlerleme!$C$11,IF(OR(P${i}="Testing",P${i}="Resolved",O${i}="Tamamlandı",O${i}="Testte"),İlerleme!$C$12,`
                + `IF(OR(O${i}="İncelemede",O${i}="Devam Ediyor",O${i}="Yeniden açıldı",O${i}="Bloklandı",O${i}="Süren",P${i}="In Progress",P${i}="Reopened",H${i}="${CUR}"),İlerleme!$C$13,İlerleme!$C$14)))`);
            c.font = F(); c.numFmt = '0%';
        });
        ws.autoFilter = `A1:AC${TN}`;
        ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }];
    }

    // ================= Yük =================
    const YN = load.length + 1;
    {
        const ws = S['Yük'];
        header(ws, 1, ['Kişi', 'Takım (kişinin)', 'Hafta', 'Tür', 'Jira', 'Gün'], [24, 12, 8, 12, 11, 8]);
        load.forEach((x, k) => [x.p, x.team, x.w, x.kind, x.key, x.d].forEach((v, j) => { setV(ws, k + 2, j + 1, v).font = F(); }));
        ws.autoFilter = `A1:F${YN}`;
        ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];
        setV(ws, 1, 8, 'Kural').font = F({ bold: true });
        ['Geliştirme yükü = kalan efor; başlangıç RC ile bitiş RC arasındaki haftalara eşit dağıtılır (en erken bu hafta).',
            `${PREV}'de bitmeyen işlerin kalanı ${CUR} haftasına (bu hafta) yazılır.`,
            "Test yükü = RC'nin sonraki haftası, Destek test sorumlusuna: iş 0,5 g, hata 0,25 g; sonraki haftalarda test ekibinin kapasitesi doldurulur.",
            `Geçmiş haftalar (${W.slice(0, curI).join(', ') || '—'}) yük hesabına girmez.`].forEach((s, k) => { setV(ws, k + 2, 8, s).font = F(); });
    }

    // ================= PoC kalemleri =================
    const P0 = 5, PN = P0 + m.poc.length - 1;
    {
        const ws = S['PoC kalemleri'];
        setV(ws, 1, 1, 'PoC test kalemleri — güncel PoC skoru hesabı').font = F({ bold: true, size: 13, color: '1F3864' });
        const a2 = setV(ws, 2, 1, `Ağırlık ve PoC sonucu GİB PoC test prosedüründen (${m.poc.length} kalem). Güncel karşılanma, bağlı Jira işinin bugünkü durumundan formülle gelir `
            + '(oranlar İlerleme sayfasında: kapatıldı / mutabık %100 · testte %50 · geliştirmede %25). Güncel puan = MAX(PoC puanı, güncel karşılanma). Mavi sütun (Değerlendirme dışı) düzenlenebilir.');
        a2.font = F({ italic: true, color: '595959' }); a2.alignment = { wrapText: true, vertical: 'top' };
        ws.mergeCells('A2:Q2'); ws.getRow(2).height = 30;
        const PH = ['Test No', 'Alan', 'Önem', 'Ağırlık', 'Başlık', 'PoC sonucu', 'PoC puanı', "PoC'de değerlendirildi", 'Jira', 'Değerlendirme dışı (Jira etiketi)', 'Plan RC', 'Jira / board durumu', 'Güncel karşılanma', 'Güncel puan', 'Değerlendirilen ağırlık', 'Ağırlıklı puan', 'Hedef kapsamda (%87,2)'];
        header(ws, 4, PH, [8, 26, 13, 7, 44, 15, 7, 9, 10, 11, 9, 16, 10, 8, 10, 9, 10]);
        ws.getRow(4).height = 42;
        const GT = (col: string, r: number) => `IFERROR(INDEX(Görevler!$${col}$2:$${col}$${TN},MATCH(I${r},Görevler!$A$2:$A$${TN},0)),"")`;
        m.poc.forEach((it, k) => {
            const r = P0 + k;
            const vals: V[] = [it.no, it.alan, it.onem, it.w, it.title, it.poc,
                `=IF(F${r}="Karşılandı",1,IF(F${r}="Kısmen karşılandı",0.5,0))`,
                `=IF(OR(F${r}="Karşılandı",F${r}="Kısmen karşılandı",F${r}="Karşılanmadı"),1,0)`,
                it.keys[0] || null, it.excluded ? 'Evet' : 'Hayır',
                `=IF(I${r}="","Takip dışı",IFERROR(INDEX(Görevler!$H$2:$H$${TN},MATCH(I${r},Görevler!$A$2:$A$${TN},0)),"Plan dışı"))`,
                `=IF(I${r}="","",${GT('O', r)})`,
                `=IF(I${r}="",0,N(${GT('AC', r)}))`,
                `=IF(J${r}="Evet","",IF(M${r}>0,MAX(G${r},M${r}),IF(H${r}=1,G${r},"")))`,
                `=IF(N${r}="",0,D${r})`,
                `=IF(N${r}="",0,D${r}*N${r})`,
                `=IF(I${r}="","Hayır",IFERROR(INDEX(Görevler!$AB$2:$AB$${TN},MATCH(I${r},Görevler!$A$2:$A$${TN},0)),"Hayır"))`];
            vals.forEach((v, j) => { const c = setV(ws, r, j + 1, v); c.font = j === 9 ? F({ color: '0000FF' }) : F(); c.border = BORDER; });
            ws.getCell(r, 13).numFmt = '0%'; ws.getCell(r, 14).numFmt = '0.00';
        });
        ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 4 }];
        ws.autoFilter = `A4:Q${PN}`;
        cf(ws, `M5:M${PN}`, [['M5>=1', 'C6EFCE'], ['M5>=0.5', 'FFEB9C'], ['M5>0', 'FCE4D6']]);
    }
    const PR = (col: string) => `'PoC kalemleri'!$${col}$${P0}:$${col}$${PN}`;

    // ================= İlerleme =================
    {
        const ws = S['İlerleme'];
        setV(ws, 1, 1, 'Güncel PoC skoru ve genel ilerleme').font = F({ bold: true, size: 14, color: '1F3864' });
        setV(ws, 2, 1, 'PoC skoru bugünkü Jira / EMS Board durumuna göre hesaplanır (projeksiyon yok). Sarı hücreler girdi.').font = F({ italic: true, color: '595959' });
        setV(ws, 3, 1, 'Aralık sonu PoC skoru hedefi').font = F({ bold: true });
        let c = setV(ws, 3, 3, m.target); c.numFmt = '0.0%'; c.font = F({ bold: true, color: '0000FF' }); c.fill = fill('FFFF00');
        setV(ws, 5, 1, `Güncel PoC skoru (${today.toLocaleDateString('tr-TR')})`).font = F({ bold: true, size: 12 });
        c = setV(ws, 5, 3, `=IFERROR(SUM(${PR('P')})/SUM(${PR('O')}),0)`); c.numFmt = '0.0%'; c.font = F({ bold: true, size: 14, color: '1F3864' });
        setV(ws, 6, 1, 'Hedefe kalan').font = F({ bold: true });
        c = setV(ws, 6, 3, '=C5-C3'); c.numFmt = '+0.0%;-0.0%;0.0%'; c.font = F({ bold: true, color: 'C00000' });
        setV(ws, 7, 1, 'Başlangıç (PoC raporu)').font = F();
        c = setV(ws, 7, 3, `=IFERROR(SUMPRODUCT(${PR('D')}*(${PR('J')}<>"Evet")*${PR('H')}*${PR('G')})/SUMPRODUCT(${PR('D')}*(${PR('J')}<>"Evet")*${PR('H')}),0)`); c.numFmt = '0.0%'; c.font = F();
        ['C5', 'C6', 'C7'].forEach(a => { ws.getCell(a).alignment = { horizontal: 'right' }; });
        setV(ws, 9, 1, 'Karşılanma kuralı (bağlı Jira işinin durumu)').font = F({ bold: true, size: 11 });
        ['Durum', '', 'Oran', 'PoC kalemi', 'Ağırlık'].forEach((h, i) => { if (h) { const x = setV(ws, 10, i + 1, h); x.font = HDR_FONT; x.fill = HDR_FILL; } });
        const rules: [string, number][] = [['Test edilip kapatıldı (Jira Closed) · müşteri ile mutabık kapatıldı', 1], ['Geliştirme tamamlandı / testte (Jira Resolved, Testing · board Tamamlandı)', 0.5],
            [`Geliştirmede (Devam, İncelemede · bu haftanın ${CUR} işleri)`, 0.25], ['Başlanmadı → PoC sonucu korunur', 0]];
        rules.forEach(([lab, v], k) => {
            const r = 11 + k;
            setV(ws, r, 1, lab).font = F();
            const x = setV(ws, r, 3, v); x.numFmt = '0%'; x.font = F({ bold: true, color: '0000FF' }); x.fill = fill('FFFF00');
            setV(ws, r, 4, v > 0 ? `=COUNTIFS(${PR('M')},C${r},${PR('J')},"<>Evet")` : `=COUNTIFS(${PR('M')},0,${PR('J')},"<>Evet")`).font = F();
            setV(ws, r, 5, v > 0 ? `=SUMIFS(${PR('D')},${PR('M')},C${r},${PR('J')},"<>Evet")` : `=SUMIFS(${PR('D')},${PR('M')},0,${PR('J')},"<>Evet")`).font = F();
        });
        setV(ws, 15, 1, 'Toplam').font = F({ bold: true });
        setV(ws, 15, 4, '=SUM(D11:D14)').font = F({ bold: true }); setV(ws, 15, 5, '=SUM(E11:E14)').font = F({ bold: true });
        setV(ws, 16, 1, 'Takip dışı kalemler ve başlanmamış işler PoC raporundaki sonucuyla sayılır; Test edilemedi / Üreticiye sorulacak / Değerlendirme dışı paydaya girmez.').font = F({ italic: true, color: '808080' });
        setV(ws, 18, 1, `Genel ilerleme (Aralık kapsamı ${devW[0]}–${devW[devW.length - 1]}, plan)`).font = F({ bold: true, size: 11 });
        ['Nokta', 'RC sırası', 'Tarih', 'Genel ilerleme (iş %)', 'Genel ilerleme (efor %)'].forEach((h, i) => {
            const x = setV(ws, 19, i + 1, h); x.font = HDR_FONT; x.fill = HDR_FILL; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        });
        ws.getRow(19).height = 30;
        const GA = `Görevler!$AA$2:$AA$${TN}`, GL = `Görevler!$L$2:$L$${TN}`, GO = `Görevler!$O$2:$O$${TN}`, NW = devW.length;
        devW.forEach((w, i) => {
            const r = 20 + i;
            const [a, b] = relRange(w);
            setV(ws, r, 1, `${w} sonu (yayın ${trDate(a)}–${trDate(b)})${w === CUR ? ' · bu hafta' : ''}`);
            setV(ws, r, 2, i + 1); setV(ws, r, 3, b);
            setV(ws, r, 4, `=IFERROR(COUNTIFS(${GA},"<="&B${r})/COUNTIFS(${GA},"<=${NW}"),0)`);
            setV(ws, r, 5, `=IFERROR(SUMIFS(${GL},${GA},"<="&B${r})/SUMIFS(${GL},${GA},"<=${NW}"),0)`);
        });
        const rT = 20 + NW;
        setV(ws, rT, 1, `Bugün (${trDate(today)}) · gerçekleşen`);
        setV(ws, rT, 4, `=IFERROR((COUNTIFS(${GA},"<=${NW}",${GO},"Tamamlandı")+COUNTIFS(${GA},"<=${NW}",${GO},"Mutabık – kapatıldı"))/COUNTIFS(${GA},"<=${NW}"),0)`);
        setV(ws, rT, 5, `=IFERROR(SUMPRODUCT(${GL},Görevler!$N$2:$N$${TN},--(${GA}<=${NW}))/SUMIFS(${GL},${GA},"<=${NW}"),0)`);
        for (let r = 20; r <= rT; r++) {
            const hl = r === 20 + curI || r === rT;
            for (let col = 1; col <= 5; col++) {
                const x = ws.getCell(r, col); x.font = F({ bold: hl }); x.border = BORDER;
                if (col >= 4) x.numFmt = '0.0%';
                if (col === 3) x.numFmt = 'dd.mm.yyyy';
                if (r === 20 + curI) x.fill = fill('FCE4D6');
            }
        }
        [62, 8, 11, 12, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    }
    const PROG_ROW = (w: string) => 20 + WI.get(w)!; // İlerleme satırı (RC sonu)
    const PROG_TODAY = 20 + devW.length;

    // ================= Plan (Gantt) =================
    const PLAN_ROW = new Map<string, number>();
    {
        const ws = S['Plan'];
        ws.properties.outlineProperties = { summaryBelow: false, summaryRight: false };
        const G0 = 20;
        const day0 = weeks[0].mon;
        const DAYS = Array.from({ length: W.length * 7 }, (_, i) => addDays(day0, i));
        const GEND = G0 + DAYS.length - 1;
        const NC = GEND + 1;
        const dayIdx = (d: Date) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(day0.getFullYear(), day0.getMonth(), day0.getDate())) / 864e5);
        const PCOLS = ['WBS', 'Jira', 'İş', 'Tür', 'Takım', 'Sorumlu', 'Grup / etiket', 'RC', 'Başlangıç', 'Bitiş', 'Süre (iş g)', 'Efor (g)', 'Kalan (g)', '%', 'Durum', 'Jira durumu', 'Test başl.', 'Test bitiş', 'Test sorumlusu'];
        const PW = [7, 10, 40, 11, 8, 16, 18, 6, 9, 9, 6, 6, 6, 5, 11, 10, 9, 9, 15];
        setV(ws, 1, 1, `${m.projectName} · Aralık planı — ${PREV} testi + ${CUR} geliştirme haftası (${trDate(MON(CUR))}–${trDate(addDays(MON(CUR), 4))}) · MS Project görünümü`).font = F({ bold: true, size: 13, color: '1F3864' });
        setV(ws, 2, 1, 'Renkli çubuk: geliştirme (takım rengi, açık ton = tamamlandı) · koyu lacivert ◆: RC yayını Cuma–Pazar · koyu gri: üst başlık/özet · sarı Jira hücresi: %87,2 hedef planı dışında eklenen iş · '
            + 'açık kırmızı satır: backlog · sol taraftaki +/− ile grupları açıp kapatın. Test takvimi: Haftalık takvim ve Test sayfaları. Başlangıç/Bitiş tarihlerini değiştirirseniz çubuklar kendiliğinden güncellenir.').font = F({ italic: true, color: '595959' });
        PCOLS.forEach((h, i) => { const c = setV(ws, 4, i + 1, h); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; ws.getColumn(i + 1).width = PW[i]; });
        W.forEach((w, k) => {
            const c0 = G0 + k * 7;
            ws.mergeCells(3, c0, 3, c0 + 6);
            const lab = w === CUR ? `BU HAFTA: ${CUR} + ${PREV} testi` : w === 'TEST' ? `Final test · ${trDate(MON(w))}` : `${w} · ${MON(w).getDate()}–${addDays(MON(w), 4).getDate()} ${MONTHS[addDays(MON(w), 4).getMonth()]}`;
            const c = setV(ws, 3, c0, lab); c.font = F({ bold: true, color: 'FFFFFF', size: 7 }); c.fill = fill(w === CUR ? 'C00000' : '2F5597'); c.alignment = { horizontal: 'center' };
        });
        DAYS.forEach((d, k) => {
            const col = G0 + k;
            const c = setV(ws, 4, col, d); c.numFmt = 'd'; c.alignment = { horizontal: 'center' }; c.font = F({ bold: true, color: 'FFFFFF', size: 8 });
            const we = d.getDay() === 0 || d.getDay() === 6;
            c.fill = fill(d.getTime() === today.getTime() ? 'C00000' : we ? '7F7F7F' : '1F3864');
            ws.getColumn(col).width = 2.9;
        });
        const nh = setV(ws, 4, NC, 'Not / kontrol'); nh.font = HDR_FONT; nh.fill = HDR_FILL;
        ws.getColumn(NC).width = 90;
        ws.getRow(4).height = 30;
        ws.views = [{ state: 'frozen', xSplit: G0 - 1, ySplit: 4, zoomScale: 85 }];

        let row = 5;
        const put = (r: number, vals: V[], o: { bold?: boolean; fillc?: string; color?: string; level?: number } = {}) => {
            const v = [...vals, ...Array(20).fill(null)];
            const note = v[19];
            if (note) setV(ws, r, NC, note).font = F({ color: '595959' });
            for (let j = 1; j <= 19; j++) {
                const val = v[j - 1];
                const c = ws.getCell(r, j);
                if (val !== null && val !== undefined) { setV(ws, r, j, val); c.font = F({ bold: o.bold, color: o.color }); }
                c.border = BORDER;
                if (o.fillc) c.fill = fill(o.fillc);
            }
            [9, 10, 17, 18].forEach(col => { ws.getCell(r, col).numFmt = 'dd.mm'; });
            ws.getCell(r, 14).numFmt = '0%';
            [12, 13].forEach(col => { ws.getCell(r, col).numFmt = '0.0;-0.0;-'; });
            setV(ws, r, 11, `=IF(AND(ISNUMBER(I${r}),ISNUMBER(J${r})),NETWORKDAYS(I${r},J${r}),"")`).font = F({ bold: o.bold });
            if (o.level) ws.getRow(r).outlineLevel = o.level;
        };
        // --- kilometre taşları
        put(row, ['1', null, 'Kilometre taşları ve test pencereleri', 'Başlık'], { bold: true, fillc: 'D9E1F2' }); row++;
        const tcount = new Map<string, number>(), teff = new Map<string, number>();
        tests.forEach(x => { tcount.set(x.week, (tcount.get(x.week) || 0) + 1); teff.set(x.week, (teff.get(x.week) || 0) + x.eff); });
        let n = 1;
        devW.forEach(w => {
            const [a, b] = relRange(w);
            const pr = PROG_ROW(w);
            put(row, [`1.${n}`, null, `◆ ${w} yayını (Cuma–Pazar)`, 'Kilometre taşı', null, null, null, w, a, b, ...Array(9).fill(null),
                `="Genel ilerleme (plan): iş "&TEXT(İlerleme!$D$${pr},"0%")&" · efor "&TEXT(İlerleme!$E$${pr},"0%")`], { level: 1, bold: true });
            setV(ws, row, G0 + dayIdx(a), '◆').font = F({ bold: true, color: 'FFFFFF' }); n++; row++;
            const tw = W[WI.get(w)! + 1];
            const s = MON(tw), e = addDays(s, 4);
            put(row, [`1.${n}`, null, `▶ ${w} testi — Destek · Pazartesi kurulum${tw === CUR ? ' · BU HAFTA' : ''}`, 'Test (takvim)', 'Destek', 'Destek takımı', null, w, s, e, null, null, null, null, null, null, s, e, null,
                `${tcount.get(tw) || 0} iş · ${(teff.get(tw) || 0).toFixed(2)} g (ayrıntı: Test sayfası)`], { level: 1, bold: tw === CUR, fillc: tw === CUR ? 'FFF2CC' : undefined });
            n++; row++;
        });
        const finalEnd = (() => { const t = MON('TEST'); for (let k = 4; k >= 0; k--) { const d = addDays(t, k); if (d.getMonth() === 11) return d; } return addDays(t, 3); })();
        put(row, [`1.${n}`, null, `◆ Final test ve bulgu haftası · hedef ${trDate(finalEnd)}`, 'Kilometre taşı', null, null, null, 'TEST', MON('TEST'), finalEnd, ...Array(9).fill(null),
            '="Güncel PoC skoru: "&TEXT(İlerleme!$C$5,"0.0%")&" · Aralık sonu hedefi "&TEXT(İlerleme!$C$3,"0.0%")'], { level: 1, bold: true });
        setV(ws, row, G0 + dayIdx(finalEnd), '◆').font = F({ bold: true, color: 'FFFFFF' }); row++;

        const SHI = new Map(m.sharedItems.map(x => [x.key, x] as const));
        const taskVals = (t: GTask, wbs: string): V[] => [wbs, t.key, t.summary, t.type, t.team, t.assignee, t.group, t.rc, t.start, t.end, null, t.effort, t.remaining, t.pct / 100, t.status, t.jiraStatus,
            t.testWeek ? MON(t.testWeek) : null, t.testWeek ? addDays(MON(t.testWeek), 4) : null, t.tester,
            [...(SHI.has(t.key) ? [`Aralık planı ${SHI.get(t.key)!.plan.toFixed(1)} g (mevcut ${(SHI.get(t.key)!.rem || 0).toFixed(1)} g, düşen ${SHI.get(t.key)!.drop.toFixed(1)} g)`] : []),
                ...(t.scope || t.rc === 'Backlog' ? [] : ['Ek kapsam (%87,2 hedef planında yok)']), ...t.notes, ...t.flags.map(([a, b]) => `${a}: ${b}`)].join('; ') || null];
        const sortIn = (a: GTask, b: GTask) => rcOrd(a.rc) - rcOrd(b.rc) || (a.assignee || '').localeCompare(b.assignee || '', 'tr') || a.key.localeCompare(b.key);
        const summaryFormulas = (r: number, a: number, b: number) => {
            if (b < a) return;
            setV(ws, r, 9, `=IF(COUNT(I${a}:I${b})=0,"",MIN(I${a}:I${b}))`);
            setV(ws, r, 10, `=IF(COUNT(J${a}:J${b})=0,"",MAX(J${a}:J${b}))`);
            setV(ws, r, 12, `=SUM(L${a}:L${b})`);
            setV(ws, r, 13, `=SUM(M${a}:M${b})`);
            setV(ws, r, 14, `=IFERROR(SUMPRODUCT(L${a}:L${b},N${a}:N${b})/SUM(L${a}:L${b}),0)`);
        };
        const mark = (r: number, t: GTask) => { if (!t.scope && t.rc !== 'Backlog') ws.getCell(r, 2).fill = fill('FFE699'); };
        const subBlock = (label: string, ts: GTask[], wbs: string, lvl: number, fillrow?: string, hdrfill = 'EDEDED') => {
            const grow = row;
            put(row, [wbs, null, `▸ ${label} (${ts.length})`, 'Özet', ts[0].team], { bold: true, fillc: hdrfill, level: lvl }); row++;
            ts.forEach((t, k) => {
                put(row, taskVals(t, `${wbs}.${k + 1}`), { level: lvl + 1, color: t.done ? '808080' : undefined, fillc: fillrow });
                mark(row, t); PLAN_ROW.set(t.key, row); row++;
            });
            summaryFormulas(grow, grow + 1, row - 1);
            setV(ws, grow, 8, ts[0].rc === 'Backlog' || ts[0].rc === 'RC1 bulgusu' ? ts[0].rc : `=IF(COUNTIF(H${grow + 1}:H${row - 1},"RC*")=0,"Havuz","")`);
            return grow;
        };
        teamsUsed.forEach((team, ti0) => {
            const ti = ti0 + 2;
            const tt = tasks.filter(t => t.team === team);
            if (!tt.length) return;
            const trow = row;
            put(row, [String(ti), null, `${teamLabel(team)} — ${tt.length} kayıt · ${tt.filter(t => t.type === 'Hata').length} hata`, 'Takım', team], { bold: true, fillc: teamColor(team)[1] }); row++;
            const finds = tt.filter(t => t.rc1Finding).sort(sortIn);
            const backl = tt.filter(t => t.backlog).sort(sortIn);
            const main = tt.filter(t => !t.rc1Finding && !t.backlog);
            let gi = 0;
            if (finds.length) { gi++; subBlock("RC1 test bulguları — düzeltme RC'si bekleniyor", finds, `${ti}.${gi}`, 1, undefined, 'FCE4D6'); }
            if (team === 'EMS') {
                const groups = new Map<string, GTask[]>();
                main.forEach(t => { const g = t.group || 'Board etiketi yok / board dışı'; groups.set(g, [...(groups.get(g) || []), t]); });
                const gkey = (g: string) => { const act = groups.get(g)!.map(t => WI.get(t.startRc || '') ?? 99); return [g.startsWith('Board etiketi yok') ? 1 : 0, Math.min(...act), g] as const; };
                [...groups.keys()].sort((a, b) => { const x = gkey(a), y = gkey(b); return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2], 'tr'); }).forEach(g => {
                    gi++;
                    const grow = subBlock(g, [...groups.get(g)!].sort(sortIn), `${ti}.${gi}`, 1);
                    const p = m.pulled[g];
                    if (p) {
                        const extra = g.startsWith('Shared') && m.sharedTotal ? ` · İş gücü: mevcut ${m.sharedTotal.rem.toFixed(1)} g → Aralık planı ${m.sharedTotal.plan.toFixed(1)} g (düşen ${m.sharedTotal.drop.toFixed(1)} g)` : '';
                        setV(ws, grow, NC, `Öne çekildi: ${p.clusters.join(', ')} sonunda ${p.n} iş birden bitiyor → grup başlangıcı ${p.start}${extra}`).font = F({ color: extra ? 'C00000' : '595959', bold: !!extra });
                    }
                });
            } else {
                [...main].sort(sortIn).forEach(t => {
                    gi++;
                    put(row, taskVals(t, `${ti}.${gi}`), { level: 1, color: t.done ? '808080' : undefined });
                    mark(row, t); PLAN_ROW.set(t.key, row); row++;
                });
            }
            if (backl.length) { gi++; subBlock('Backlog — Aralık dışı', backl, `${ti}.${gi}`, 1, 'FFC7CE', 'FF9999'); }
            setV(ws, trow, 9, `=IF(COUNTIFS(Görevler!$D$2:$D$${TN},"${team}",Görevler!$J$2:$J$${TN},">0")=0,"",_xlfn.MINIFS(Görevler!$J$2:$J$${TN},Görevler!$D$2:$D$${TN},"${team}"))`);
            setV(ws, trow, 10, `=IF(COUNTIFS(Görevler!$D$2:$D$${TN},"${team}",Görevler!$K$2:$K$${TN},">0")=0,"",_xlfn.MAXIFS(Görevler!$K$2:$K$${TN},Görevler!$D$2:$D$${TN},"${team}"))`);
            setV(ws, trow, 12, `=SUMIFS(Görevler!$L$2:$L$${TN},Görevler!$D$2:$D$${TN},"${team}")`);
            setV(ws, trow, 13, `=SUMIFS(Görevler!$M$2:$M$${TN},Görevler!$D$2:$D$${TN},"${team}")`);
            setV(ws, trow, 14, `=IFERROR(1-M${trow}/L${trow},0)`);
        });
        // --- kapasite aktiviteleri
        if (m.activities.length) {
            const sec = teamsUsed.length + 2;
            put(row, [String(sec), null, 'Destek, koordinasyon ve kapasite tamamlama aktiviteleri', 'Başlık'], { bold: true, fillc: 'D9E1F2' }); row++;
            const grp = new Map<string, typeof m.activities>();
            m.activities.forEach(a => { const k = `${a.team}|${a.p}|${a.text}`; grp.set(k, [...(grp.get(k) || []), a]); });
            [...grp.entries()].sort((a, b) => TEAM_ORDER(a[1][0].team) - TEAM_ORDER(b[1][0].team) || a[1][0].p.localeCompare(b[1][0].p, 'tr')).forEach(([, lst], k) => {
                const ws_ = [...lst].sort((a, b) => WI.get(a.w)! - WI.get(b.w)!);
                const tot = Math.round(ws_.reduce((s, a) => s + a.d, 0) * 100) / 100;
                put(row, [`${sec}.${k + 1}`, null, ws_[0].text, 'Aktivite', ws_[0].team, ws_[0].p, null, ws_[ws_.length - 1].w, MON(ws_[0].w), addDays(MON(ws_[ws_.length - 1].w), 4), null, tot, tot, 0, 'Planlandı', null, null, null, null,
                    `Kapasite payı: ${ws_.map(a => `${a.w} %${Math.round(100 * a.pct)}`).join(' · ')}`], { level: 1 });
                row++;
            });
        }
        const PLAN_END = row - 1;
        // --- Gantt koşullu biçim
        const c0 = CL(G0), d = `${c0}$4`, wkd = `WEEKDAY(${d},2)<6`, inbar = `${d}>=$I5,${d}<=$J5`;
        const rules: [string, string][] = [
            [`AND($D5="Kilometre taşı",${inbar})`, '1F3864'],
            [`AND($D5="Takım",ISNUMBER($I5),${inbar},${wkd})`, '595959'],
            [`AND($D5="Özet",ISNUMBER($I5),${inbar},${wkd})`, '808080'],
            [`AND($D5="Test (takvim)",${inbar},${wkd})`, '7F7F7F'],
        ];
        teamsUsed.forEach(team => {
            rules.push([`AND($E5="${team}",$D5<>"Takım",$D5<>"Özet",$N5>=1,ISNUMBER($I5),${inbar},${wkd})`, teamColor(team)[1]]);
            rules.push([`AND($E5="${team}",$D5<>"Takım",$D5<>"Özet",$D5<>"Test (takvim)",ISNUMBER($I5),${inbar},${wkd})`, teamColor(team)[0]]);
        });
        rules.push([`WEEKDAY(${d},2)>5`, 'F2F2F2']);
        rules.push([`${d}=DATE(${today.getFullYear()},${today.getMonth() + 1},${today.getDate()})`, 'FCE4D6']);
        cf(ws, `${c0}5:${CL(GEND)}${PLAN_END}`, rules);
        ws.autoFilter = `A4:S${PLAN_END}`;
        [17, 18, 19].forEach(c => { ws.getColumn(c).hidden = true; });
        ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:4' } as Partial<ExcelJS.PageSetup>;
    }

    // ================= Test =================
    const TWL = (w: string) => {
        const tested = W[WI.get(w)! - 1];
        const when = `${trDate(MON(w))}${w === CUR ? ' · BU HAFTA' : WI.get(w)! < curI ? ' (geçmiş)' : ''}`;
        return `${tested} testi\n${when}`;
    };
    {
        const ws = S['Test'];
        setV(ws, 1, 1, `Test planı — Destek ekibi · ${PREV} testi bu hafta (${trDate(MON(CUR))}–${trDate(addDays(MON(CUR), 4))}) · ${CUR} testi ${trDate(addDays(MON(CUR), 7))} Pazartesi kurulumla başlar`).font = F({ bold: true, size: 13, color: '1F3864' });
        const a2 = setV(ws, 2, 1, `Her RC'nin işleri bir sonraki hafta Destek tarafından test edilir. Bu satırlar Plan'da geliştirme satırı değildir; takvimi Haftalık takvim sayfasındadır. ${PREV} testi (bu hafta) atanmış haliyle: iş 0,5 g, hata 0,25 g. `
            + `Sonraki sürüm testleri ${m.testers.filter(p => p !== 'Vedat GÖKOĞLU').join(', ')} kapasitelerini dolduracak şekilde dağıtıldı; kalem eforu = kişinin haftalık test kapasitesi / kalem sayısı.`);
        a2.font = F({ italic: true, color: '595959' }); a2.alignment = { wrapText: true, vertical: 'top' };
        ws.mergeCells('A2:N2'); ws.getRow(2).height = 36;
        const hr = 4;
        ['Test sorumlusu', ...TESTW.map(TWL), 'Toplam'].forEach((h, i) => {
            const c = setV(ws, hr, i + 1, h); c.font = HDR_FONT; c.fill = TESTW[i - 1] === CUR ? fill('C00000') : HDR_FILL; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        });
        ws.getRow(hr).height = 30;
        m.testers.forEach((p, k) => {
            const i = hr + 1 + k;
            setV(ws, i, 1, p).font = F({ bold: true });
            TESTW.forEach((w, j) => { const c = setV(ws, i, j + 2, `=SUMIFS(Görevler!$V$2:$V$${TN},Görevler!$U$2:$U$${TN},$A${i},Görevler!$T$2:$T$${TN},"${w}")`); c.numFmt = '0.00 "g"'; c.font = F(); });
            const c = setV(ws, i, TESTW.length + 2, `=SUM(B${i}:${CL(TESTW.length + 1)}${i})`); c.numFmt = '0.00 "g"'; c.font = F({ bold: true });
        });
        const tot = hr + m.testers.length + 1;
        setV(ws, tot, 1, 'Toplam (iş sayısı)').font = F({ bold: true });
        TESTW.forEach((w, j) => { setV(ws, tot, j + 2, `=COUNTIF(Görevler!$T$2:$T$${TN},"${w}")`).font = F({ bold: true }); });
        const start = tot + 2;
        header(ws, start, ['Test haftası', 'Test edilen RC', 'Jira', 'İş', 'Tür', 'Takım', 'Geliştiren', 'Test sorumlusu', 'Test başl.', 'Test bitiş', 'Test eforu (g)', 'Jira durumu', 'Board durumu', 'Test durumu', 'Not'],
            [16, 9, 10, 44, 6, 8, 18, 20, 9, 9, 8, 11, 11, 26, 40]);
        const TS: Record<string, string> = { 'Test geçti': 'C6EFCE', Testte: 'FFEB9C', 'Test bekliyor': 'DDEBF7', 'Geliştirme sürüyor – testte doğrulanacak': 'F8CBAD' };
        let r = start + 1;
        [CUR, ...TESTW.filter(w => w !== CUR)].forEach(w => {
            const rows = tests.filter(x => x.week === w).sort((a, b) => a.tester.localeCompare(b.tester, 'tr') || a.key.localeCompare(b.key));
            if (!rows.length) return;
            const c = setV(ws, r, 1, `${TWL(w).replace('\n', ' · ')} — ${rows.length} iş · ${rows.reduce((s, x) => s + x.eff, 0).toFixed(2)} g`); c.font = F({ bold: true, color: 'FFFFFF' });
            for (let j = 1; j <= 15; j++) ws.getCell(r, j).fill = fill(w === CUR ? 'C00000' : '2F5597');
            r++;
            rows.forEach(x => {
                [TWL(x.week).split('\n')[0], x.rc, x.key, x.summary, x.type, x.team, x.dev, x.tester, x.start, x.end, x.eff, x.jstatus, x.bstatus, x.tstatus, x.note || null]
                    .forEach((v, j) => { const cc = setV(ws, r, j + 1, v); cc.font = F(); cc.border = BORDER; });
                ws.getCell(r, 9).numFmt = ws.getCell(r, 10).numFmt = 'dd.mm';
                if (TS[x.tstatus]) ws.getCell(r, 14).fill = fill(TS[x.tstatus]);
                if (w !== CUR) ws.getRow(r).outlineLevel = 1;
                r++;
            });
        });
        ws.views = [{ state: 'frozen', xSplit: 3, ySplit: start }];
        ws.autoFilter = `A${start}:O${r - 1}`;
    }

    // ================= Kişi yükü =================
    {
        const ws = S['Kişi yükü'];
        setV(ws, 1, 1, 'Kişi yükü — yük / kapasite (gün) · geliştirme + test · bu haftadan itibaren').font = F({ bold: true, size: 13, color: '1F3864' });
        setV(ws, 2, 1, 'Yeşil: %95 altı · sarı: %95–100 · turuncu: %100–150 (fazla mesai) · kırmızı: %150 üstü (iş gücü eksik). Formüller Yük, Kaynaklar ve RC takvimi sayfalarından hesaplanır.').font = F({ italic: true, color: '595959' });
        setV(ws, 4, 1, 'Takım'); setV(ws, 4, 2, 'Kişi'); setV(ws, 4, 3, 'Rol');
        LW.forEach((w, i) => {
            const c = 4 + i * 3;
            ws.mergeCells(3, c, 3, c + 2);
            setV(ws, 3, c, w === CUR ? `${w} · ${trDate(MON(w))} (bu hafta)` : w === 'TEST' ? `Final test · ${trDate(MON(w))}` : `${w} · ${trDate(MON(w))}`);
            setV(ws, 4, c, 'Yük'); setV(ws, 4, c + 1, 'Kap.'); setV(ws, 4, c + 2, 'Doluluk');
        });
        const TC = 4 + LW.length * 3;
        setV(ws, 4, TC, 'Toplam yük'); setV(ws, 4, TC + 1, 'Toplam kap.'); setV(ws, 4, TC + 2, 'Doluluk');
        for (const rr of [3, 4]) for (let c = 1; c <= TC + 2; c++) { const cell = ws.getCell(rr, c); cell.font = HDR_FONT; cell.fill = HDR_FILL; cell.alignment = { horizontal: 'center', wrapText: true }; }
        ws.getColumn(1).width = 9; ws.getColumn(2).width = 22; ws.getColumn(3).width = 22;
        for (let c = 4; c <= TC + 2; c++) ws.getColumn(c).width = 7.5;
        const isDol = (c: number) => c >= 4 && (c - 4) % 3 === 2;
        let r = 5;
        teamsUsed.forEach(team => {
            const people = res.filter(x => x[1] === team);
            if (!people.length) return;
            const a = r;
            people.forEach(p => {
                const ri = 2 + resIdx.get(p[0])!;
                setV(ws, r, 1, team).font = F(); setV(ws, r, 2, p[0]).font = F({ bold: true }); setV(ws, r, 3, p[2]).font = F();
                LW.forEach((w, i) => {
                    const c = 4 + i * 3;
                    setV(ws, r, c, `=SUMIFS(Yük!$F$2:$F$${YN},Yük!$A$2:$A$${YN},$B${r},Yük!$C$2:$C$${YN},"${w}")`);
                    setV(ws, r, c + 1, `=Kaynaklar!$D$${ri}*'RC takvimi'!$I$${CAL_ROW(w)}*Kaynaklar!$${WCOL.get(w)}$${ri}`);
                    setV(ws, r, c + 2, `=IFERROR(${CL(c)}${r}/${CL(c + 1)}${r},0)`);
                });
                setV(ws, r, TC, '=' + LW.map((_, i) => `${CL(4 + i * 3)}${r}`).join('+'));
                setV(ws, r, TC + 1, '=' + LW.map((_, i) => `${CL(5 + i * 3)}${r}`).join('+'));
                setV(ws, r, TC + 2, `=IFERROR(${CL(TC)}${r}/${CL(TC + 1)}${r},0)`);
                r++;
            });
            const b = r - 1;
            setV(ws, r, 2, `${team} toplamı`);
            for (let c = 4; c <= TC + 2; c++) setV(ws, r, c, isDol(c) ? `=IFERROR(${CL(c - 2)}${r}/${CL(c - 1)}${r},0)` : `=SUM(${CL(c)}${a}:${CL(c)}${b})`);
            for (let c = 1; c <= TC + 2; c++) { ws.getCell(r, c).fill = fill('EDEDED'); ws.getCell(r, c).font = F({ bold: true }); }
            r++;
        });
        const LEND = r - 1;
        for (let rr = 5; rr <= LEND; rr++) for (let c = 4; c <= TC + 2; c++) {
            const cell = ws.getCell(rr, c);
            if (!cell.font?.bold) cell.font = F();
            cell.numFmt = isDol(c) ? '0%' : '0.0';
        }
        for (let i = 0; i <= LW.length; i++) {
            const c = CL(6 + i * 3);
            cf(ws, `${c}5:${c}${LEND}`, [[`${c}5>1.5`, 'FF7C80'], [`${c}5>1`, 'F8CBAD'], [`${c}5>=0.95`, 'FFEB9C'], [`AND(ISNUMBER(${c}5),${c}5>0)`, 'C6EFCE']]);
        }
        ws.views = [{ state: 'frozen', xSplit: 3, ySplit: 4 }];
    }

    // ---- yük tablosu (Kontrol, Özet ve Haftalık takvim için sabit değerler)
    const L = new Map<string, number>();
    load.forEach(x => L.set(`${x.p}|${x.w}`, (L.get(`${x.p}|${x.w}`) || 0) + x.d));
    const BASE = new Map(res.map(r => [r[0], r[3]] as const));
    const capOf = (p: string, w: string) => (BASE.get(p) ?? 5) * wk(w).factor * AV(p, w);

    // ================= Kontrol =================
    {
        const ws = S['Kontrol'];
        setV(ws, 1, 1, 'Kontrol listesi').font = F({ bold: true, size: 13, color: '1F3864' });
        setV(ws, 2, 1, `Hazırlık anındaki (${today.toLocaleDateString('tr-TR')}) durum. Kapasite satırları sabit değerdir; güncel doluluk için Kişi yükü sayfasına bakın.`).font = F({ italic: true, color: '595959' });
        header(ws, 4, ['Konu', 'Jira / kişi', 'İş', 'Takım', 'RC', 'Ayrıntı'], [30, 22, 46, 9, 8, 60]);
        const items: [string, string, string, string, string, string][] = [];
        const home = new Map(res.map(r => [r[0], r[1]] as const));
        [...L.entries()].filter(([k]) => LW.includes(k.split('|')[1]))
            .sort((a, b) => LW.indexOf(a[0].split('|')[1]) - LW.indexOf(b[0].split('|')[1]) || b[1] - a[1])
            .forEach(([k, v]) => {
                const [p, w] = k.split('|');
                const c = capOf(p, w);
                if (v > c + 0.01) items.push([`Kapasite aşımı${v > 1.5 * c ? ' (en yüksek yükün üstü)' : ''}`, p, '', home.get(p) || '', w, c ? `${v.toFixed(1)} / ${c.toFixed(1)} g · %${Math.round(100 * v / c)}` : `${v.toFixed(1)} g · izinli`]);
            });
        m.phaseNotes.forEach(([a, p, d]) => items.push([a, p, '', 'EMS', `${CUR}–${devW[devW.length - 1]}`, d]));
        Object.entries(m.pulled).forEach(([g, p]) => items.push(['Grup başlangıcı öne çekildi', g, '', 'EMS', p.start, `${p.clusters.join(', ')} sonunda ${p.n} iş birden bitiyor (>3) → grup ${p.start} haftasından başlatıldı; kalan efor haftalara yayıldı`]));
        const ordered = [...tasks].sort(orderKey);
        ordered.forEach(t => {
            t.flags.forEach(([a, b]) => items.push([a, t.key, t.summary, t.team, t.rc, b]));
            if (t.rc === PREV && !t.done && PREV !== CUR) items.push([`${PREV} bitmedi → ${PREV} testine dahil`, t.key, t.summary, t.team, PREV, `${t.status} · kalan ${t.remaining || 0} g bu haftaya yazıldı`]);
        });
        m.poc.forEach(it => { if (it.rc === 'Havuz' && it.poc !== 'Karşılandı') items.push(['PoC kalemi havuzda (Aralık skoruna katkı yok)', it.keys[0], `${it.no} · ${it.title}`, '', 'Havuz', `${it.onem} · ağırlık ${it.w} · PoC: ${it.poc}`]); });
        ordered.forEach(t => {
            if (t.rc === 'RC1 bulgusu') items.push(["RC1 bulgusu – düzeltme RC'si bekleniyor", t.key, t.summary, t.team, t.rc, `${t.status} · ${t.assignee}`]);
            if (t.rc === 'Backlog') items.push(["Backlog'a alındı", t.key, t.summary, t.team, 'Backlog', `${t.status} · ${t.assignee}`]);
            if (t.scope && !WI.has(t.rc)) items.push(['Hedef kapsamda ama Aralık planında yok', t.key, t.summary, t.team, t.rc, `${t.status} · ${t.assignee} · %87,2 için gerekli`]);
        });
        const prio = ['Kapasite', 'Spam grubu', 'Shared mailbox faz', 'Hedef kapsamda', 'PoC', 'RC1 bulgusu', 'Backlog', 'Grup', `${PREV} bitmedi`, 'Jira farkı', 'Jira RC', 'Sorumlu', 'Tahmin', 'Aralık filtresinde'];
        const pr = (s: string) => { const i = prio.findIndex(p => s.startsWith(p)); return i < 0 ? 99 : i; };
        items.sort((a, b) => pr(a[0]) - pr(b[0]));
        items.forEach((it, k) => {
            const i = k + 5;
            it.forEach((v, j) => { const c = setV(ws, i, j + 1, v); c.font = F(); c.border = BORDER; });
            if (it[0].startsWith('Kapasite')) ws.getCell(i, 1).fill = fill(it[0].includes('üstü') ? 'FF7C80' : 'F8CBAD');
        });
        ws.autoFilter = `A4:F${4 + items.length}`;
        ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 4 }];
    }

    // ================= Kapsam =================
    {
        const ws = S['Kapsam'];
        const SC = (col: string) => `Görevler!$${col}$2:$${col}$${TN}`;
        const NW = devW.length;
        setV(ws, 1, 1, '%87,2 hedef planı ile mevcut plan — kapsam karşılaştırması').font = F({ bold: true, size: 14, color: '1F3864' });
        setV(ws, 2, 1, `Hedef planı: kullanıcının verdiği ${tasks.filter(t => t.scope).length} iş. Bu işlerin tamamı teslim edilirse PoC skoru %${(m.target * 100).toFixed(1).replace('.', ',')} olur. Mevcut planda bu listenin dışında kalan işler "ek kapsam" sayıldı; Plan sayfasında Jira hücresi sarı.`).font = F({ italic: true, color: '595959' });
        const rows: [string, string, string][] = [
            ['Hedef kapsamdaki iş', `=COUNTIF(${SC('AB')},"Evet")`, '0'],
            [`  → Aralık planında (${devW[0]}–${devW[NW - 1]})`, `=COUNTIFS(${SC('AB')},"Evet",${SC('AA')},"<=${NW}")`, '0'],
            ['  → Aralık planı dışında (havuz)', `=COUNTIFS(${SC('AB')},"Evet",${SC('AA')},">${NW}")`, '0'],
            ['Ek kapsam: planda olup hedef listede olmayan', `=COUNTIFS(${SC('AB')},"Hayır",${SC('AA')},"<=${NW}")`, '0'],
            ['  → test bulgusu düzeltmesi (hata)', `=COUNTIFS(${SC('AB')},"Hayır",${SC('AA')},"<=${NW}",${SC('C')},"Hata")`, '0'],
            ['  → ek geliştirme (iş)', `=COUNTIFS(${SC('AB')},"Hayır",${SC('AA')},"<=${NW}",${SC('C')},"<>Hata")`, '0'],
            ['  → bunlardan açık olan', `=COUNTIFS(${SC('AB')},"Hayır",${SC('AA')},"<=${NW}",${SC('O')},"<>Tamamlandı")`, '0'],
            ['Hedef kapsamın kalan eforu (g)', `=SUMIFS(${SC('M')},${SC('AB')},"Evet",${SC('AA')},"<=${NW}")`, '0.0'],
            ['Ek kapsamın kalan eforu (g)', `=SUMIFS(${SC('M')},${SC('AB')},"Hayır",${SC('AA')},"<=${NW}")`, '0.0'],
            ['Güncel PoC skoru', '=İlerleme!$C$5', '0.0%'],
            ['Hedef', '=İlerleme!$C$3', '0.0%'],
        ];
        rows.forEach(([lab, f, nf], k) => {
            const i = k + 4;
            setV(ws, i, 1, lab).font = F({ bold: !lab.startsWith('  ') });
            const c = setV(ws, i, 3, f); c.numFmt = nf; c.font = F({ bold: true });
        });
        ws.getColumn(1).width = 44; ws.getColumn(2).width = 2; ws.getColumn(3).width = 11;
        let r = 4 + rows.length + 1;
        const pocmap = new Map<string, typeof m.poc>();
        m.poc.forEach(it => it.keys.forEach(k => pocmap.set(k, [...(pocmap.get(k) || []), it])));
        const pocTxt = (k: string) => (pocmap.get(k) || []).map(x => `${x.no} (${x.onem}, a${x.w}, ${x.poc})`).join('; ') || null;
        const mut = [...tasks].filter(t => t.mutabik).sort(orderKey);
        setV(ws, r, 1, `A) %87,2 listesinde olup geliştirme planında olmayan ${mut.length} madde — müşteri ile mutabık kalınarak kapatıldı (PoC'de karşılandı)`).font = F({ bold: true, size: 11, color: '375623' }); r++;
        ['Jira', 'İş', 'Takım', 'Sorumlu', 'Plan RC', 'Durum', 'PoC test kalemi', 'Not'].forEach((h, i) => { const c = setV(ws, r, i + 4, h); c.font = HDR_FONT; c.fill = fill('375623'); });
        r++;
        mut.forEach(t => {
            [t.key, t.summary, t.team, t.assignee, t.rc, t.status, pocTxt(t.key), t.notes.join('; ')].forEach((v, i) => { const c = setV(ws, r, i + 4, v); c.font = F(); c.border = BORDER; c.fill = fill('E2EFDA'); });
            r++;
        });
        r++;
        setV(ws, r, 1, 'B) Ek kapsam — %87,2 hedef planında olmayan ama Aralık planına girmiş işler').font = F({ bold: true, size: 11 }); r++;
        ['Jira', 'İş', 'Tür', 'Takım', 'Sorumlu', 'RC', 'Durum', 'Kalan (g)', 'Kategori', 'Board grubu', 'PoC test kalemi'].forEach((h, i) => { const c = setV(ws, r, i + 4, h); c.font = HDR_FONT; c.fill = HDR_FILL; });
        r++;
        const CATS = ['Ek geliştirme (board)', 'Ek geliştirme', 'Test bulgusu düzeltmesi', 'Tamamlandı'];
        const cat = (t: GTask) => t.done ? 'Tamamlandı' : t.type === 'Hata' ? 'Test bulgusu düzeltmesi' : t.boardStatus ? 'Ek geliştirme (board)' : 'Ek geliştirme';
        tasks.filter(t => !t.scope && WI.has(t.rc)).sort((a, b) => CATS.indexOf(cat(a)) - CATS.indexOf(cat(b)) || WI.get(a.rc)! - WI.get(b.rc)! || a.key.localeCompare(b.key)).forEach(t => {
            [t.key, t.summary, t.type, t.team, t.assignee, t.rc, t.status, t.remaining, cat(t), t.group, pocTxt(t.key)].forEach((v, i) => {
                const c = setV(ws, r, i + 4, v); c.font = F({ color: t.done ? '808080' : undefined }); c.border = BORDER;
                if (i === 8 && cat(t).startsWith('Ek geliştirme')) c.fill = fill('FFE699');
            });
            ws.getCell(r, 11).numFmt = '0.0;-0.0;-';
            r++;
        });
        if (m.sharedTotal) {
            r++;
            setV(ws, r, 1, 'C) Shared mailbox iş gücü — mevcut efor, Aralık planı ve düşürülen').font = F({ bold: true, size: 11, color: 'C00000' }); r++;
            ['Jira', 'İş', 'Mevcut kalan efor (g)', 'Aralık planı (g)', 'Düşen (g)', 'Not'].forEach((h, i) => { const c = setV(ws, r, i + 4, h); c.font = HDR_FONT; c.fill = fill('C00000'); });
            r++; const a = r;
            m.sharedItems.forEach(x => {
                [x.key, x.summary, x.rem, x.plan, x.rem !== null ? `=F${r}-G${r}` : null, x.rem === null ? 'Tahmin yok' : x.drop ? `${x.rem} g → ${x.plan} g düşürüldü` : 'Tahmin korundu']
                    .forEach((v, i) => { const c = setV(ws, r, i + 4, v); c.font = F(); c.border = BORDER; if (i >= 2 && i <= 4) c.numFmt = '0.0'; });
                r++;
            });
            setV(ws, r, 4, 'Toplam').font = F({ bold: true });
            [6, 7, 8].forEach(col => { const c = setV(ws, r, col, `=SUM(${CL(col)}${a}:${CL(col)}${r - 1})`); c.font = F({ bold: true }); c.numFmt = '0.0'; });
            const c = setV(ws, r, 9, `=IFERROR(H${r}/F${r},0)`); c.numFmt = '"düşüş "0%'; c.font = F({ bold: true, color: 'C00000' });
            r++;
            const sh = m.sharedAlloc;
            setV(ws, r, 4, `Haftalık dağılım (Berat DALSUNA): ${Object.entries(sh).map(([w, v]) => `${w} ${v.toFixed(1)} g`).join(' · ')} · %85 geliştirme (toplam yük eşitlendi), %15 test ve eksik kapatma · kapasite üstünde (over-kontenjan)`).font = F({ italic: true, color: '595959' });
        }
        'DEFGHIJKLMN'.split('').forEach((col, i) => { ws.getColumn(col).width = [11, 46, 8, 9, 18, 8, 12, 9, 22, 26, 36][i]; });
        ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 3 }];
    }

    // ================= Haftalık takvim =================
    {
        const ws = S['Haftalık takvim'];
        setV(ws, 1, 1, 'Haftalık takvim — kim hangi hafta ne yapıyor (geliştirme + test + destek)').font = F({ bold: true, size: 14, color: '1F3864' });
        setV(ws, 2, 1, '■ iş grubu (board etiketi) · • açık iş · ✓ tamamlandı · → sonraki haftaya devam · ▶ Destek testi · ◆ destek / koordinasyon aktivitesi. '
            + 'Gruplar başladıkları haftada ayrıntılı, sonraki haftalarda faz özeti olarak yazılır. Renk: yük/kapasite (yeşil < %95 · sarı ≤ %100 · turuncu ≤ %150 · kırmızı > %150). Geçmiş haftalar gri.').font = F({ italic: true, color: '595959' });
        ws.getColumn(1).width = 9; ws.getColumn(2).width = 19;
        W.forEach((w, i) => {
            ws.getColumn(3 + i).width = 44;
            const lab = (w === 'TEST' ? `Final test · ${trDate(MON(w))}–${trDate(addDays(MON(w), 4))}` : `${w} · ${trDate(MON(w))}–${trDate(addDays(MON(w), 4))}`) + (w === CUR ? ' · BU HAFTA' : '');
            const c = setV(ws, 4, 3 + i, lab); c.font = HDR_FONT; c.fill = w === CUR ? fill('C00000') : HDR_FILL; c.alignment = { horizontal: 'center' };
        });
        ['Takım', 'Kişi'].forEach((h, j) => { const c = setV(ws, 4, j + 1, h); c.font = HDR_FONT; c.fill = HDR_FILL; });
        const tcount = new Map<string, number>();
        tests.forEach(x => tcount.set(x.week, (tcount.get(x.week) || 0) + 1));
        const testLbl = (w: string) => WI.get(w)! === 0 ? '—' : `▶ ${W[WI.get(w)! - 1]} sürüm testleri · Pzt kurulum · ${tcount.get(w) || 0} iş${WI.get(w)! > curI ? ` · ${m.testers.filter(p => p !== 'Vedat GÖKOĞLU').map(p => p.split(' ')[p.split(' ').length - 2] || p).join(' / ')}` : ''}`;
        let r = 5;
        ([['◆ Yayın', (w: string) => w !== 'TEST' ? `◆ ${w} yayını · ${trDate(wk(w).relFrom!)}–${trDate(wk(w).relTo!)}` : '◆ Hedef: 31 Ara'], ['▶ Test', testLbl]] as [string, (w: string) => string][]).forEach(([lab, fn]) => {
            setV(ws, r, 2, lab).font = F({ bold: true });
            W.forEach((w, i) => { const c = setV(ws, r, 3 + i, fn(w)); c.font = F({ bold: true, color: '1F3864' }); c.fill = fill('D9E1F2'); });
            r++;
        });
        setV(ws, r, 2, 'Genel ilerleme (plan, efor)').font = F({ bold: true });
        W.forEach((w, i) => { const c = setV(ws, r, 3 + i, `=İlerleme!E${w === 'TEST' ? PROG_ROW(devW[devW.length - 1]) : PROG_ROW(w)}`); c.numFmt = '"İlerleme "0%'; c.font = F(); c.fill = fill('EDE7F6'); });
        r += 2;
        ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 4, zoomScale: 90 }];

        const T_ = new Map(tasks.map(t => [t.key, t] as const));
        const SP = m.spamAlloc, SHA = m.sharedAlloc, SHT = m.sharedTotal;
        const spamTitle = 'Spam ve zararlı yazılım', shTitle = 'Shared mailbox / klasör paylaşımı';
        const spamKeys = new Set(tasks.filter(t => t.group === spamTitle && t.assignee === 'İlker BALTACI' && ['RC2', 'RC3', 'RC4', 'RC5'].includes(t.rc) && !t.done).map(t => t.key));
        const shKeys = new Set(tasks.filter(t => t.group === shTitle && t.assignee === 'Berat DALSUNA' && !t.done).map(t => t.key));
        const SHI = new Map(m.sharedItems.map(x => [x.key, x] as const));
        type Sym = '✓' | '•' | '→' | '↪';
        const byPerson = new Map<string, Map<string, [Sym, GTask][]>>();
        const push = (p: string, w: string, x: [Sym, GTask]) => { if (!byPerson.has(p)) byPerson.set(p, new Map()); const mm = byPerson.get(p)!; mm.set(w, [...(mm.get(w) || []), x]); };
        tasks.forEach(t => {
            if (!WI.has(t.rc) || !t.assignee || spamKeys.has(t.key) || shKeys.has(t.key)) return;
            if (t.done) { push(t.assignee, t.rc, ['✓', t]); return; }
            let wsx = W.slice(WI.get(t.startRc || t.rc)!, WI.get(t.rc)! + 1);
            if (WI.get(t.rc)! < curI) wsx = [t.rc, CUR];
            wsx.forEach(w => push(t.assignee, w, [WI.get(w)! < WI.get(t.rc)! ? '→' : WI.get(w)! > WI.get(t.rc)! ? '↪' : '•', t]));
        });
        const testsBy = new Map<string, typeof tests>();
        tests.forEach(x => testsBy.set(`${x.tester}|${x.week}`, [...(testsBy.get(`${x.tester}|${x.week}`) || []), x]));
        const actsBy = new Map<string, typeof m.activities>();
        m.activities.forEach(a => actsBy.set(`${a.p}|${a.w}`, [...(actsBy.get(`${a.p}|${a.w}`) || []), a]));
        const gweeks = new Map<string, Set<string>>(), gcount = new Map<string, Set<string>>();
        byPerson.forEach((wd, p) => wd.forEach((lst, w) => lst.forEach(([sym, t]) => {
            if (!t.group || sym === '✓') return;
            const k = `${p}|${t.group}`;
            if (!gweeks.has(k)) { gweeks.set(k, new Set()); gcount.set(k, new Set()); }
            gweeks.get(k)!.add(w); gcount.get(k)!.add(t.key);
        })));
        const tLine = (sym: Sym, t: GTask) => `${sym} ${t.key} ${t.summary.slice(0, 34)}${t.remaining && sym !== '✓' ? ` · ${t.remaining.toFixed(1)} g` : ''}${sym === '→' ? ` (→${t.rc})` : sym === '↪' ? ` (${t.rc}'den)` : ''}`;
        type Sty = null | 'b' | 'red' | 'gray' | 'act';
        const STY: Record<string, Font> = { null: F({ size: 8 }), b: F({ size: 8, bold: true }), red: F({ size: 8, bold: true, color: 'C00000' }), gray: F({ size: 8, color: '808080' }), act: F({ size: 8, bold: true, color: '375623' }) };
        const cellLines = (p: string, w: string) => {
            const out: [string, Sty][] = [];
            const capx = capOf(p, w), ld = L.get(`${p}|${w}`) || 0;
            if (AV(p, w) === 0) out.push(['İZİN', 'red']);
            else if (WI.get(w)! >= curI && ld) out.push([capx ? `Yük ${ld.toFixed(1)} / ${capx.toFixed(1)} g (%${Math.round(100 * ld / capx)})` : `Yük ${ld.toFixed(1)} g`, 'b']);
            if (p === 'İlker BALTACI' && spamKeys.size) {
                const sp = [...spamKeys].map(k => T_.get(k)!).sort((a, b) => a.key.localeCompare(b.key));
                const first = W[Math.min(...sp.map(t => WI.get(t.startRc || t.rc)!))];
                const last = sp.map(t => t.rc).sort((a, b) => WI.get(b)! - WI.get(a)!)[0];
                if (w === first) { out.push([`■ ${spamTitle} — geliştirme başladı (${sp.length} iş, ${last}'e kadar)`, 'b']); sp.forEach(t => out.push([`• ${t.key} ${t.summary.slice(0, 36)}`, null])); }
                else if (SP[w] !== undefined && WI.get(w)! === curI) out.push([`■ Spam geliştirmeleri ve PR incelemelerinin devamı (${sp.length} iş · ${SP[w].toFixed(1)} g)`, 'red']);
                else if (SP[w] !== undefined) out.push([`■ Spam geliştirmelerinin test bulgularıyla tamamlanması (${sp.length} iş · ${SP[w].toFixed(1)} g)`, 'b']);
            }
            if (p === 'Berat DALSUNA' && shKeys.size) {
                const shl = [...shKeys].map(k => T_.get(k)!).sort((a, b) => a.key.localeCompare(b.key));
                const devws = Object.keys(SHA).filter(x => x !== 'RC6');
                if (w === devws[0]) {
                    out.push([`■ ${shTitle} — geliştirme (${devws[0]}–${devws[devws.length - 1]}) · ${(SHA[w] || 0).toFixed(1)} g`, 'b']);
                    if (SHT) out.push([`İş gücü: mevcut ${SHT.rem.toFixed(1)} g → Aralık planı ${SHT.plan.toFixed(1)} g · düşen ${SHT.drop.toFixed(1)} g`, 'red']);
                    shl.forEach(t => out.push([`• ${t.key} ${t.summary.slice(0, 30)} · ${(SHI.get(t.key)?.plan || 0).toFixed(1)} / ${(t.remaining || 0).toFixed(1)} g`, null]));
                } else if (devws.includes(w)) out.push([`■ Shared mailbox — geliştirme devam (${shl.length} iş · ${(SHA[w] || 0).toFixed(1)} g)`, 'b']);
                else if (SHA[w] !== undefined) {
                    out.push([`■ Shared mailbox — test ve eksiklerin kapatılması (${shl.length} iş · ${SHA[w].toFixed(1)} g)`, 'b']);
                    if (SHT) out.push([`Aralık toplamı ${SHT.plan.toFixed(1)} g / mevcut ${SHT.rem.toFixed(1)} g`, 'red']);
                }
            }
            const items = byPerson.get(p)?.get(w) || [];
            const groups = new Map<string, [Sym, GTask][]>();
            items.forEach(x => { const g = x[1].group || ''; groups.set(g, [...(groups.get(g) || []), x]); });
            [...groups.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || a.localeCompare(b, 'tr')).forEach(g => {
                const lst = [...groups.get(g)!].sort((a, b) => '✓•→↪'.indexOf(a[0]) - '✓•→↪'.indexOf(b[0]) || a[1].key.localeCompare(b[1].key));
                const open = lst.filter(x => x[0] !== '✓'), done = lst.filter(x => x[0] === '✓');
                if (g) {
                    const gw = [...(gweeks.get(`${p}|${g}`) || [])].sort((a, b) => WI.get(a)! - WI.get(b)!);
                    const multi = gw.length > 1 && (gcount.get(`${p}|${g}`)?.size || 0) >= 2;
                    if (open.length && multi && w !== gw[0]) out.push([`■ ${g} — ${w === gw[gw.length - 1] ? 'tamamlanma' : 'devam'} (${open.length} iş)`, 'b']);
                    else if (open.length) { out.push([`■ ${g}`, 'b']); open.forEach(x => out.push([tLine(...x), null])); }
                    if (done.length) { if (!open.length) out.push([`■ ${g}`, 'b']); done.forEach(x => out.push([tLine(...x), 'gray'])); }
                } else lst.forEach(x => out.push([tLine(...x), x[0] === '✓' ? 'gray' : null]));
            });
            const tl = testsBy.get(`${p}|${w}`) || [];
            if (tl.length) {
                out.push([`▶ ${tl[0].rc} sürüm testleri: ${tl.length} iş · ${tl.reduce((s, x) => s + x.eff, 0).toFixed(1)} g`, 'b']);
                out.push([`   ${tl.map(x => x.key.replace('MPS-', '')).join(', ')}`, null]);
            }
            (actsBy.get(`${p}|${w}`) || []).forEach(a => out.push([`◆ ${a.text} · ${a.d.toFixed(1)} g (%${Math.round(100 * a.pct)})`, 'act']));
            return { out, ld, capx };
        };
        teamsUsed.forEach(team => {
            const people = res.filter(p => p[1] === team && (byPerson.has(p[0]) || [...testsBy.keys()].some(k => k.startsWith(`${p[0]}|`)) || [...actsBy.keys()].some(k => k.startsWith(`${p[0]}|`)) || ['İlker BALTACI', 'Berat DALSUNA'].includes(p[0])));
            if (!people.length) return;
            setV(ws, r, 1, teamLabel(team)).font = F({ bold: true });
            for (let col = 1; col <= 2 + W.length; col++) ws.getCell(r, col).fill = fill(teamColor(team)[1]);
            r++;
            people.forEach(([name, , role]) => {
                const a = setV(ws, r, 1, team); a.font = F(); a.alignment = { vertical: 'top' };
                const b = setV(ws, r, 2, `${name}\n${role}`); b.font = F({ bold: true }); b.alignment = { wrapText: true, vertical: 'top' };
                let maxl = 2;
                W.forEach((w, i) => {
                    const { out, ld, capx } = cellLines(name, w);
                    const c = ws.getCell(r, 3 + i);
                    if (out.length) c.value = { richText: out.map(([tx, st], k) => ({ text: tx + (k < out.length - 1 ? '\n' : ''), font: STY[String(st)] })) };
                    c.alignment = { wrapText: true, vertical: 'top' };
                    if (WI.get(w)! < curI) c.fill = fill('F2F2F2');
                    else if (AV(name, w) === 0) c.fill = fill('FFC7CE');
                    else if (ld && capx) { const q = ld / capx; c.fill = fill(q > 1.5 ? 'FFC7CE' : q > 1.0001 ? 'FCE4D6' : q >= 0.95 ? 'FFF2CC' : 'E2EFDA'); }
                    maxl = Math.max(maxl, out.reduce((s, [tx]) => s + 1 + Math.floor(tx.length / 62), 0));
                });
                ws.getRow(r).height = Math.min(409, 11 * maxl + 3);
                for (let col = 1; col <= 2 + W.length; col++) ws.getCell(r, col).border = { bottom: { style: 'thin', color: argb('BFBFBF') }, right: { style: 'thin', color: argb('D9D9D9') } };
                r++;
            });
        });
        r++;
        setV(ws, r, 2, 'Takvim dışı').font = F({ bold: true });
        setV(ws, r, 3, `RC1 test bulguları (RC bekliyor): ${tasks.filter(t => t.rc === 'RC1 bulgusu').map(t => t.key).join(', ')}`).font = F({ size: 8 });
        setV(ws, r + 1, 3, `Backlog: ${tasks.filter(t => t.rc === 'Backlog').map(t => t.key).join(', ')}`).font = F({ size: 8, color: 'C00000' });
    }

    // ================= Özet =================
    {
        const ws = S['Özet'];
        setV(ws, 1, 1, `${m.projectName} · Aralık planı (${devW[0]}–${devW[devW.length - 1]}) — ${today.toLocaleDateString('tr-TR')}`).font = F({ bold: true, size: 14, color: '1F3864' });
        setV(ws, 2, 1, `Kaynak: PlanAsistan projesi (görevler, kaynaklar, RC takvimi, izinler) + GİB PoC test kalemleri ve %87,2 hedef listesi · Bu hafta: ${CUR} geliştirme + ${PREV} testi (Destek) · RC yayını Cuma–Pazar, testi sonraki Pazartesi kurulumla · hedef 31 Ara`).font = F({ italic: true, color: '595959' });
        let r = 4;
        setV(ws, r, 1, 'PoC skoru (ayrıntı: İlerleme, PoC kalemleri)').font = F({ bold: true, size: 11 }); r++;
        ([[`Güncel PoC skoru (${today.toLocaleDateString('tr-TR')})`, '=İlerleme!C5', '0.0%'], ['Aralık sonu hedefi', '=İlerleme!C3', '0.0%'], ['Hedefe kalan', '=İlerleme!C6', '+0.0%;-0.0%;0.0%'],
            ['Başlangıç (PoC raporu)', '=İlerleme!C7', '0.0%'], ['Genel ilerleme bugün (efor)', `=İlerleme!E${PROG_TODAY}`, '0.0%'], ['Genel ilerleme bugün (iş)', `=İlerleme!D${PROG_TODAY}`, '0.0%']] as [string, string, string][])
            .forEach(([lab, f, nf]) => {
                setV(ws, r, 1, lab).font = F({ bold: true });
                const c = setV(ws, r, 2, f); c.numFmt = nf; c.font = F({ bold: true, size: lab.includes('Güncel') ? 11 : 9 });
                r++;
            });
        r++;
        const cols = ['Takım', ...devW, 'RC1 bulgusu', 'Havuz', 'Backlog', 'Toplam'];
        const NCo = cols.length, LC = CL(NCo - 1);
        const hdr = () => cols.forEach((h, i) => { const c = setV(ws, r, i + 1, h); c.font = HDR_FONT; c.fill = h === CUR ? fill('C00000') : HDR_FILL; c.alignment = { horizontal: 'center' }; });
        setV(ws, r, 1, "İş sayısı (bitiş RC'sine göre)").font = F({ bold: true, size: 11 }); r++;
        hdr(); r++;
        let a = r;
        teamsUsed.forEach(team => {
            setV(ws, r, 1, teamLabel(team)).font = F({ bold: true });
            cols.slice(1, -1).forEach((w, j) => { setV(ws, r, j + 2, `=COUNTIFS(Görevler!$D$2:$D$${TN},"${team}",Görevler!$H$2:$H$${TN},"${w}")`).font = F(); });
            setV(ws, r, NCo, `=SUM(B${r}:${LC}${r})`).font = F({ bold: true });
            r++;
        });
        setV(ws, r, 1, 'Toplam').font = F({ bold: true });
        for (let j = 2; j <= NCo; j++) setV(ws, r, j, `=SUM(${CL(j)}${a}:${CL(j)}${r - 1})`).font = F({ bold: true });
        r += 2;
        setV(ws, r, 1, 'Kalan efor (gün, açık işler)').font = F({ bold: true, size: 11 }); r++;
        hdr(); r++;
        a = r;
        teamsUsed.forEach(team => {
            setV(ws, r, 1, teamLabel(team)).font = F({ bold: true });
            cols.slice(1, -1).forEach((w, j) => { const c = setV(ws, r, j + 2, `=SUMIFS(Görevler!$M$2:$M$${TN},Görevler!$D$2:$D$${TN},"${team}",Görevler!$H$2:$H$${TN},"${w}")`); c.font = F(); c.numFmt = '0.0;-0.0;-'; });
            const c = setV(ws, r, NCo, `=SUM(B${r}:${LC}${r})`); c.numFmt = '0.0;-0.0;-'; c.font = F({ bold: true });
            r++;
        });
        setV(ws, r, 1, 'Toplam').font = F({ bold: true });
        for (let j = 2; j <= NCo; j++) { const c = setV(ws, r, j, `=SUM(${CL(j)}${a}:${CL(j)}${r - 1})`); c.font = F({ bold: true }); c.numFmt = '0.0;-0.0;-'; }
        r += 2;
        setV(ws, r, 1, 'Takım doluluğu (yük / kapasite · geliştirme + test)').font = F({ bold: true, size: 11 }); r++;
        ['Takım', ...LW.map(w => w === CUR ? `${w} · bu hafta` : w === 'TEST' ? 'Final test' : w)].forEach((h, i) => { const c = setV(ws, r, i + 1, h); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = { horizontal: 'center' }; });
        r++; a = r;
        teamsUsed.forEach(team => {
            setV(ws, r, 1, teamLabel(team)).font = F({ bold: true });
            LW.forEach((w, j) => {
                const col = WCOL.get(w)!;
                const c = setV(ws, r, j + 2, `=IFERROR(SUMIFS(Yük!$F$2:$F$${YN},Yük!$B$2:$B$${YN},"${team}",Yük!$C$2:$C$${YN},"${w}")/`
                    + `(SUMPRODUCT((Kaynaklar!$B$2:$B$${RES_N}="${team}")*Kaynaklar!$D$2:$D$${RES_N}*Kaynaklar!$${col}$2:$${col}$${RES_N})*'RC takvimi'!$I$${CAL_ROW(w)}),0)`);
                c.numFmt = '0%'; c.font = F();
            });
            r++;
        });
        cf(ws, `B${a}:${CL(1 + LW.length)}${r - 1}`, [[`B${a}>1.5`, 'FF7C80'], [`B${a}>1`, 'F8CBAD'], [`B${a}>=0.95`, 'FFEB9C'], [`B${a}>0`, 'C6EFCE']]);
        r++;
        setV(ws, r, 1, 'RC takvimi').font = F({ bold: true, size: 11 }); r++;
        ['RC', 'Geliştirme', 'Yayın (◆ Cuma–Pazar)', 'Test (Destek, Pazartesi kurulum)'].forEach((h, i) => { const c = setV(ws, r, i + 1, h); c.font = HDR_FONT; c.fill = HDR_FILL; });
        r++;
        devW.forEach(w => {
            const x = wk(w);
            [w, `${trDate(x.mon)}–${trDate(x.fri)}`, `${trDate(x.relFrom!)}–${trDate(x.relTo!)}`, `${trDate(x.testFrom!)}–${trDate(x.testTo!)}`].forEach((v, j) => {
                const c = setV(ws, r, j + 1, v); c.font = F({ bold: w === PREV || w === CUR });
                if (w === CUR && j <= 1) c.fill = fill('FCE4D6');
                if (w === PREV && (j === 0 || j === 3)) c.fill = fill('FCE4D6');
            });
            r++;
        });
        ['Final', '—', 'Hedef 31 Ara', `${trDate(MON('TEST'))}–${trDate(addDays(MON('TEST'), 4))} (final test ve bulgu)`].forEach((v, j) => { setV(ws, r, j + 1, v).font = F(); });
        r += 2;
        setV(ws, r, 1, 'Öne çıkanlar (hazırlık anı)').font = F({ bold: true, size: 11 }); r++;
        const over = [...L.entries()].filter(([k, v]) => LW.includes(k.split('|')[1]) && v > capOf(k.split('|')[0], k.split('|')[1]) * 1.5).sort((x, y) => y[1] - x[1]);
        const prevOpen = tasks.filter(t => t.rc === PREV && !t.done);
        const noEst = tasks.filter(t => t.flags.some(([f]) => f === 'Tahmin yok'));
        const rcdiff = tasks.filter(t => t.flags.some(([f]) => f === 'Jira RC etiketi farklı'));
        const jdiff = tasks.filter(t => t.flags.some(([f]) => f.startsWith('Jira farkı')));
        const tcur = tests.filter(x => x.week === CUR);
        const hl = [
            `• Bu hafta Destek ${tcur.length} ${PREV} işini test ediyor (${tcur.reduce((s, x) => s + x.eff, 0).toFixed(1)} g); ${prevOpen.length} tanesi ${PREV}'de bitmedi, testte doğrulanacak.`,
            Object.keys(m.pulled).length ? `• Grup başlangıcı öne çekildi: ${Object.entries(m.pulled).map(([g, p]) => `${g} → ${p.start} (${p.n} iş ${p.clusters.join(', ')} sonunda)`).join('; ')}.` : '',
            `• En yüksek yükün (%150) üstünde ${over.length} kişi-hafta var${over.length ? `; en kritik: ${over.slice(0, 4).map(([k, v]) => `${k.replace('|', ' ')} (${v.toFixed(1)} g)`).join(', ')}` : ''}.`,
            rcdiff.length ? `• EMS'te ${rcdiff.length} işte board RC'si Jira etiketinden farklı; plan board'a göre yapıldı, Jira'nın güncellenmesi gerekiyor (Kontrol).` : '',
            jdiff.length ? `• ${jdiff.length} kilitli işte Jira farklı değer getirdi; plan korundu (Kontrol › Jira farkı).` : '',
            `• Tahmini olmayan ${noEst.length} açık iş yük hesabına girmedi (Kontrol).`,
            m.sharedTotal ? `• Shared mailbox iş gücü: mevcut ${m.sharedTotal.rem.toFixed(1)} g → Aralık planı ${m.sharedTotal.plan.toFixed(1)} g; ${m.sharedTotal.drop.toFixed(1)} g düşürüldü; Berat kapasite üstünde. Ayrıntı: Kapsam C.` : '',
        ].filter(Boolean);
        hl.forEach(s => { setV(ws, r, 1, s).font = F({ size: 10 }); r++; });
        r++;
        setV(ws, r, 1, 'Kurallar ve varsayımlar').font = F({ bold: true, size: 11 }); r++;
        [
            "RC (bitiş) = görevin RC etiketi (EMS işlerinde EMS Board esas); çok haftalık işlerde başlangıç = bitiş RC'si − sprint sayısı + 1. Etiketsiz kapanmış işler uygulamadaki sprintine göre.",
            'Sorumlu = uygulamadaki kaynak; efor = uygulamadaki ortalama tahmin (gün); ilerleme % = uygulamadaki ilerleme (yoksa Jira harcanan / kalan).',
            "Takım = Jira bileşeni (öncelik EMS > İstemci > Destek > DSS); board'daki her iş EMS.",
            `${PREV}'de bitmeyen işler ${PREV} testine dahil edildi; kalan efor bu haftanın yüküne yazıldı.`,
            "Test: her RC'nin işleri bir sonraki hafta Destek tarafından test edilir (iş 0,5 g, hata 0,25 g); araştırma, Destek ve DSS işleri hariç. Sonraki haftalarda test ekibinin kapasitesi doldurulur.",
            "Faz planları: Spam (İlker BALTACI) ve Shared mailbox (Berat DALSUNA) faz dağılımıyla planlandı (Kontrol).",
            'Kapasite: haftalık 5 g × katılım; final test haftası 1 Ocak tatili nedeniyle %80; izinler müsaitlik sütunlarında.',
            'PoC skoru: Σ(ağırlık × puan) / Σ değerlendirilen ağırlık; Karşılandı 1 · Kısmen 0,5 · Karşılanmadı 0; Test edilemedi / Üreticiye sorulacak / Değerlendirme dışı paydaya girmez.',
            'Güncel PoC skoru: bağlı Jira işi kapatıldıysa %100, testteyse %50, geliştirmedeyse (bu haftanın RC işleri dahil) %25; puan = MAX(PoC puanı, karşılanma). Projeksiyon yok.',
            "%87,2 hedef planı: kullanıcının verdiği hedef listesi; listede olmayan plan işleri \"ek kapsam\" (Kapsam sayfası). RC1 testi bulguları ayrı grupta; backlog etiketliler Aralık dışı.",
            'Görevler, Yük, Kaynaklar ve RC takvimi sayfaları PlanAsistan / Supabase alanlarıyla düz tablo formatında.',
        ].forEach(s => { setV(ws, r, 1, `• ${s}`).font = F(); r++; });
        ws.getColumn(1).width = 26;
        for (let c = 2; c <= 11; c++) ws.getColumn(c).width = 13;
    }
    return wb;
};

/** Excel dosyasının baytları (tarayıcıda indirme, sunucuda yükleme için) */
export const gibWorkbookBuffer = async (m: GibModel): Promise<Uint8Array> => {
    const buf = await buildGibWorkbook(m).xlsx.writeBuffer();
    return new Uint8Array(buf as ArrayBuffer);
};

export const gibExportFileName = (projectName: string, today: Date) => {
    const d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return `${projectName.replace(/[^\p{L}\p{N}]+/gu, '-')}-Aralik-plani-${d}.xlsx`;
};
