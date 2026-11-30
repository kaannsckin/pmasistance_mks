import json, sys, datetime as dt
from collections import defaultdict, Counter
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter as CL
from openpyxl.formatting.rule import FormulaRule
from openpyxl.comments import Comment

m = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
D = dt.date
WEEKS = ['RC1', 'RC2', 'RC3', 'RC4', 'RC5', 'RC6', 'TEST']
WI = {w: i for i, w in enumerate(WEEKS)}
MON = {'RC1': D(2026, 11, 16), 'RC2': D(2026, 11, 23), 'RC3': D(2026, 11, 30), 'RC4': D(2026, 12, 7),
       'RC5': D(2026, 12, 14), 'RC6': D(2026, 12, 21), 'TEST': D(2026, 12, 28)}
TODAY = D(2026, 11, 30)
TEAMS = ['EMS', 'İstemci', 'Destek', 'Genel', 'DSS']
TEAM_LABEL = {'EMS': 'EMS takımı', 'İstemci': 'İstemci takımı', 'Destek': 'Destek (test) takımı',
              'Genel': 'Genel / takımı belirsiz', 'DSS': 'DSS takımı'}
COL = {'EMS': ('2E75B6', '9DC3E6'), 'İstemci': ('548235', 'A9D18E'), 'Destek': ('C55A11', 'F4B183'),
       'Genel': ('7030A0', 'C9B3E3'), 'DSS': ('1F8E8E', '9FD6D6')}
WLABEL = {'RC1': 'RC1', 'RC2': 'RC2', 'RC3': 'RC3 · bu hafta', 'RC4': 'RC4', 'RC5': 'RC5', 'RC6': 'RC6', 'TEST': 'Final test'}
FONT = 'Arial'
def F(**k): return Font(name=FONT, size=k.pop('size', 9), **k)
def fill(c): return PatternFill('solid', start_color=c, end_color=c)
thin = Side(style='thin', color='D9D9D9')
BORDER = Border(bottom=thin)
HDR_FILL = fill('1F3864'); HDR_FONT = F(bold=True, color='FFFFFF')
POC = json.load(open(sys.argv[3]))
AV = {(p, w): v for p, w, v in m.get('avail', [])}
ACTS = m.get('activities', [])
SHI = {x['key']: x for x in m.get('shared_items', [])}
SHT = m.get('shared_total', {})
WCOL = {'RC3': 'F', 'RC4': 'G', 'RC5': 'H', 'RC6': 'I', 'TEST': 'J'}
tasks = m['tasks']; tests = m['tests']; load = m['load']; res = m['resources']
for t in tasks:
    for k in ('start', 'end'):
        if t.get(k): t[k] = D.fromisoformat(t[k])
def tr(d): return f"{d.day} {['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'][d.month-1]}"
def rel(w):  # release Fri-Sun
    return MON[w] + dt.timedelta(days=4), MON[w] + dt.timedelta(days=6)

wb = Workbook()
ws_sum = wb.active; ws_sum.title = 'Özet'
ws_prog = wb.create_sheet('İlerleme')
ws_scope = wb.create_sheet('Kapsam')
ws_plan = wb.create_sheet('Plan')
ws_week = wb.create_sheet('Haftalık takvim')
ws_test = wb.create_sheet('Test')
ws_load = wb.create_sheet('Kişi yükü')
ws_ctrl = wb.create_sheet('Kontrol')
ws_poc = wb.create_sheet('PoC kalemleri')
ws_task = wb.create_sheet('Görevler')
ws_yuk = wb.create_sheet('Yük')
ws_res = wb.create_sheet('Kaynaklar')
ws_cal = wb.create_sheet('RC takvimi')

def header(ws, row, cols, widths=None):
    for i, h in enumerate(cols, 1):
        c = ws.cell(row, i, h); c.font = HDR_FONT; c.fill = HDR_FILL
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    if widths:
        for i, w in enumerate(widths, 1): ws.column_dimensions[CL(i)].width = w

# ================= Takvim =================
header(ws_cal, 1, ['Hafta kodu', 'Ad', 'Geliştirme başlangıç', 'Geliştirme bitiş', 'Yayın başlangıç (Cuma)',
                   'Yayın bitiş (Pazar)', 'Test başlangıç (Pazartesi kurulum)', 'Test bitiş', 'Kapasite çarpanı', 'Not'],
       [11, 16, 14, 14, 14, 14, 16, 12, 11, 50])
for i, w in enumerate(WEEKS, 2):
    ws_cal.cell(i, 1, w); ws_cal.cell(i, 2, WLABEL[w])
    ws_cal.cell(i, 3, MON[w]); ws_cal.cell(i, 4, MON[w] + dt.timedelta(days=4))
    if w != 'TEST':
        a, b = rel(w); ws_cal.cell(i, 5, a); ws_cal.cell(i, 6, b)
        nm = MON[w] + dt.timedelta(days=7)
        ws_cal.cell(i, 7, nm); ws_cal.cell(i, 8, nm + dt.timedelta(days=4))
    ws_cal.cell(i, 9, 0.8 if w == 'TEST' else 1).font = F(color='0000FF')
    ws_cal.cell(i, 10, {'RC1': 'Geçmiş', 'RC2': 'Geçen hafta · testi bu hafta (Destek)', 'RC3': 'Bu hafta geliştirme · testi 7 Ara kurulumla',
                        'TEST': 'Final test ve bulgu haftası · 1 Oca tatil (kapasite %80) · hedef 31 Ara'}.get(w, ''))
    for c in range(3, 9): ws_cal.cell(i, c).number_format = 'dd.mm.yyyy'
    for c in range(1, 11): ws_cal.cell(i, c).font = F() if c != 9 else F(color='0000FF')
ws_cal.cell(10, 1, 'Mavi değerler girdi: kapasite çarpanı Kişi yükü ve Özet doluluk formüllerini besler.').font = F(italic=True, color='808080')

# ================= Kaynaklar =================
header(ws_res, 1, ['Kişi', 'Takım', 'Rol', 'Haftalık kapasite (g)', 'Jira kullanıcısı'], [24, 10, 30, 14, 18])
for i, r in enumerate(res, 2):
    for j, v in enumerate(r, 1):
        c = ws_res.cell(i, j, v); c.font = F(color='0000FF') if j == 4 else F()
RES_N = len(res) + 1
for j, w in enumerate(['RC3', 'RC4', 'RC5', 'RC6', 'TEST'], 6):
    c = ws_res.cell(1, j, f'Müsaitlik {w if w != "TEST" else "Final"}'); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = Alignment(horizontal='center', wrap_text=True)
    ws_res.column_dimensions[CL(j)].width = 11
    for i, r_ in enumerate(res, 2):
        v = AV.get((r_[0], w), 1)
        c = ws_res.cell(i, j, v); c.number_format = '0%'; c.font = F(color='0000FF'); c.fill = fill('FFC7CE') if v < 1 else PatternFill()
ws_res.cell(RES_N + 2, 1, 'Tam zamanlı 5 g/hafta, yarı zamanlı 2,5 g/hafta; test ekibi kapasiteleri kullanıcıdan (Fatma %60, Numan %75, Sakine %80). Müsaitlik: izin vb. (İlker BALTACI RC4 izinli). Mavi hücreler düzenlenebilir.').font = F(italic=True, color='808080')

# ================= Görevler (flat data) =================
TCOLS = ['Jira', 'İş', 'Tür', 'Takım', 'Sorumlu', 'Grup (board etiketi)', 'Epic', 'RC (bitiş)', 'Başlangıç RC',
         'Başlangıç', 'Bitiş', 'Efor (g)', 'Kalan (g)', 'Tamamlanma %', 'Durum', 'Jira durumu', 'Board durumu',
         'Jira RC', 'Board RC', 'Test haftası', 'Test sorumlusu', 'Test eforu (g)', 'Efor kaynağı', 'Kaynak dosya',
         'İnceleyen', 'Not', 'RC sırası', 'Hedef kapsam (%87,2)', 'PoC karşılanma']
header(ws_task, 1, TCOLS, [11, 46, 8, 9, 20, 24, 30, 9, 9, 11, 11, 8, 8, 9, 13, 12, 12, 8, 8, 9, 20, 8, 26, 12, 14, 60, 9, 10, 10])
order_key = lambda t: (TEAMS.index(t['team']), WI.get(t['rc'], 98) if t['rc'] != 'Havuz' else 99, t['key'])
TROW = {}
for i, t in enumerate(sorted(tasks, key=order_key), 2):
    TROW[t['key']] = i
    vals = [t['key'], t['summary'], t['type'], t['team'], t['assignee'], t['group'], t['epic'], t['rc'], t.get('start_rc'),
            t.get('start'), t.get('end'), t['effort'], t['remaining'], (t['pct'] or 0) / 100, t['status'], t['jira_status'],
            t['board_status'], t['jira_rc'], t['board_rc'], t.get('test_week'), t.get('tester'), t.get('test_eff') or None,
            t['effort_src'], t['src'], t['reviewer'], '; '.join(t['notes'])]
    for j, v in enumerate(vals, 1):
        c = ws_task.cell(i, j, v); c.font = F()
    ws_task.cell(i, 10).number_format = ws_task.cell(i, 11).number_format = 'dd.mm.yyyy'
    ws_task.cell(i, 14).number_format = '0%'
TN = len(tasks) + 1
for i in range(2, TN + 1):
    c = ws_task.cell(i, 27, f'=IFERROR(MATCH(H{i},\'RC takvimi\'!$A$2:$A$7,0),99)'); c.font = F()
for t in tasks:
    c = ws_task.cell(TROW[t['key']], 28, 'Evet' if t['scope'] else 'Hayır'); c.font = F(color='0000FF')
for i in range(2, TN + 1):
    c = ws_task.cell(i, 29, f'=IF(OR(O{i}="Mutabık – kapatıldı",P{i}="Closed"),İlerleme!$C$11,IF(OR(P{i}="Testing",P{i}="Resolved",O{i}="Tamamlandı",O{i}="Testte"),İlerleme!$C$12,'
                             f'IF(OR(O{i}="İncelemede",O{i}="Devam Ediyor",O{i}="Yeniden açıldı",O{i}="Bloklandı",O{i}="Süren",P{i}="In Progress",P{i}="Reopened",H{i}="RC3"),İlerleme!$C$13,İlerleme!$C$14)))')
    c.font = F(); c.number_format = '0%'
ws_task.auto_filter.ref = f'A1:AC{TN}'; ws_task.freeze_panes = 'C2'

# ================= Yük (long) =================
header(ws_yuk, 1, ['Kişi', 'Takım (kişinin)', 'Hafta', 'Tür', 'Jira', 'Gün'], [24, 12, 8, 12, 11, 8])
for i, (p, team, w, k, key, d) in enumerate(load, 2):
    for j, v in enumerate([p, team, w, k, key, round(d, 3)], 1): ws_yuk.cell(i, j, v).font = F()
YN = len(load) + 1
ws_yuk.auto_filter.ref = f'A1:F{YN}'; ws_yuk.freeze_panes = 'A2'
ws_yuk.cell(1, 8, 'Kural').font = F(bold=True)
for i, s in enumerate(['Geliştirme yükü = kalan efor; başlangıç RC ile bitiş RC arasındaki haftalara eşit dağıtılır (en erken bu hafta).',
                       'RC2\'de bitmeyen işlerin kalanı RC3 haftasına (bu hafta) yazılır.',
                       'Test yükü = RC\'nin sonraki haftası, Destek test sorumlusuna: iş 0,5 g, hata 0,25 g.',
                       'Geçmiş haftalar (RC1, RC2) yük hesabına girmez.'], 2):
    ws_yuk.cell(i, 8, s).font = F()

# ================= Plan (Gantt) =================
ws = ws_plan
G0 = 20  # column T
DAYS = [D(2026, 11, 16) + dt.timedelta(days=i) for i in range(49)]
GEND = G0 + len(DAYS) - 1
PCOLS = ['WBS', 'Jira', 'İş', 'Tür', 'Takım', 'Sorumlu', 'Grup / etiket', 'RC', 'Başlangıç', 'Bitiş', 'Süre (iş g)',
         'Efor (g)', 'Kalan (g)', '%', 'Durum', 'Jira durumu', 'Test başl.', 'Test bitiş', 'Test sorumlusu']
PW = [7, 10, 40, 11, 8, 16, 18, 6, 9, 9, 6, 6, 6, 5, 11, 10, 9, 9, 15]
ws['A1'] = 'GİB · Aralık planı — RC2 testi + RC3 geliştirme haftası (30 Kas–4 Ara) · MS Project görünümü'
ws['A1'].font = F(bold=True, size=13, color='1F3864')
ws['A2'] = ('Renkli çubuk: geliştirme (takım rengi, açık ton = tamamlandı) · '
            'koyu lacivert ◆: RC yayını Cuma–Pazar · koyu gri: üst başlık/özet · sarı Jira hücresi: %87,2 hedef planı dışında eklenen iş · açık kırmızı satır: backlog · sol taraftaki +/− ile grupları açıp kapatın. Test takvimi: Haftalık takvim ve Test sayfaları. '
            'Başlangıç/Bitiş tarihlerini değiştirirseniz çubuklar kendiliğinden güncellenir.')
ws['A2'].font = F(italic=True, color='595959')
for i, h in enumerate(PCOLS, 1):
    c = ws.cell(4, i, h); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    ws.column_dimensions[CL(i)].width = PW[i - 1]
for wi, w in enumerate(WEEKS):
    c0 = G0 + wi * 7
    ws.merge_cells(start_row=3, start_column=c0, end_row=3, end_column=c0 + 6)
    lab = {'RC3': 'BU HAFTA: RC3 + RC2 testi', 'TEST': 'Final test · 28 Ara'}.get(w, f"{w} · {MON[w].day}–{(MON[w]+dt.timedelta(days=4)).day} {tr(MON[w]).split()[1]}")
    c = ws.cell(3, c0, lab); c.font = F(bold=True, color='FFFFFF', size=7)
    c.fill = fill('C00000' if w == 'RC3' else '2F5597'); c.alignment = Alignment(horizontal='center')
for k, d in enumerate(DAYS):
    col = G0 + k
    c = ws.cell(4, col, d); c.number_format = 'd'; c.alignment = Alignment(horizontal='center')
    c.font = F(bold=True, color='FFFFFF', size=8)
    c.fill = fill('C00000' if d == TODAY else ('7F7F7F' if d.weekday() >= 5 else '1F3864'))
    ws.column_dimensions[CL(col)].width = 2.9
NC = GEND + 1
c = ws.cell(4, NC, 'Not / kontrol'); c.font = HDR_FONT; c.fill = HDR_FILL
ws.column_dimensions[CL(NC)].width = 90
ws.row_dimensions[4].height = 30
ws.freeze_panes = ws.cell(5, G0)
ws.sheet_properties.outlinePr.summaryBelow = False

row = 5
def put(r, vals, bold=False, fillc=None, color=None, level=0, hidden=False):
    vals = list(vals) + [None] * (20 - len(vals))
    note = vals[19]; vals = vals[:19]
    if note: ws.cell(r, NC, note).font = F(color='595959')
    for j, v in enumerate(vals, 1):
        if v is None: continue
        c = ws.cell(r, j, v); c.font = F(bold=bold, color=color) if color else F(bold=bold)
        if fillc: c.fill = fill(fillc)
    for j in range(1, 20):
        ws.cell(r, j).border = BORDER
        if fillc: ws.cell(r, j).fill = fill(fillc)
    for col in (9, 10, 17, 18): ws.cell(r, col).number_format = 'dd.mm'
    ws.cell(r, 14).number_format = '0%'
    for col in (12, 13): ws.cell(r, col).number_format = '0.0;-0.0;-'
    ws.cell(r, 11).value = f'=IF(AND(ISNUMBER(I{r}),ISNUMBER(J{r})),NETWORKDAYS(I{r},J{r}),"")'
    ws.cell(r, 11).font = F(bold=bold)
    if level: ws.row_dimensions[r].outline_level = level
    if hidden: ws.row_dimensions[r].hidden = True

# --- milestones
put(row, ['1', None, 'Kilometre taşları ve test pencereleri', 'Başlık'], bold=True, fillc='D9E1F2'); MS_ROW = row; row += 1
tcount = Counter(t['week'] for t in tests); teff = defaultdict(float)
for t in tests: teff[t['week']] += t['eff']
n = 1
for w in WEEKS[:-1]:
    a, b = rel(w)
    pr = 8 + WI[w]
    put(row, [f'1.{n}', None, f'◆ {w} yayını (Cuma–Pazar)', 'Kilometre taşı', None, None, None, w, a, b] + [None] * 9 +
        [f'="Genel ilerleme (plan): iş "&TEXT(İlerleme!$D${pr+12},"0%")&" · efor "&TEXT(İlerleme!$E${pr+12},"0%")'], level=1, bold=True)
    ws.cell(row, G0 + DAYS.index(a), '◆').font = F(bold=True, color='FFFFFF'); n += 1; row += 1
    tw = WEEKS[WI[w] + 1]
    s = MON[tw]; e = s + dt.timedelta(days=4)
    lbl = f'▶ {w} testi — Destek · Pazartesi kurulum' + (' · BU HAFTA' if tw == 'RC3' else '')
    put(row, [f'1.{n}', None, lbl, 'Test (takvim)', 'Destek', 'Destek takımı', None, w, s, e, None, None, None, None, None, None, s, e, None,
              f'{tcount[tw]} iş · {teff[tw]:.2f} g (ayrıntı: Test sayfası)'], level=1, bold=(tw == 'RC3'),
        fillc='FFF2CC' if tw == 'RC3' else None)
    n += 1; row += 1
put(row, [f'1.{n}', None, '◆ Final test ve bulgu haftası · hedef 31 Ara', 'Kilometre taşı', None, None, None, 'TEST',
          MON['TEST'], D(2026, 12, 31)] + [None] * 9 +
        ['="Güncel PoC skoru: "&TEXT(İlerleme!$C$5,"0.0%")&" · Aralık sonu hedefi "&TEXT(İlerleme!$C$3,"0.0%")'], level=1, bold=True)
ws.cell(row, G0 + DAYS.index(D(2026, 12, 31)), '◆').font = F(bold=True, color='FFFFFF'); row += 1
MS_END = row - 1

PLAN_ROW = {}
def task_vals(t, wbs):
    return [wbs, t['key'], t['summary'], t['type'], t['team'], t['assignee'], t['group'], t['rc'], t.get('start'), t.get('end'),
            None, t['effort'], t['remaining'], (t['pct'] or 0) / 100, t['status'], t['jira_status'],
            MON[t['test_week']] if t.get('test_week') else None,
            MON[t['test_week']] + dt.timedelta(days=4) if t.get('test_week') else None, t.get('tester'),
            '; '.join(([f"Aralık planı {SHI[t['key']]['plan']:.1f} g (mevcut {SHI[t['key']]['rem'] or 0:.1f} g, düşen {SHI[t['key']]['drop']:.1f} g)"] if t['key'] in SHI else []) + ([] if t['scope'] or t['rc'] == 'Backlog' else ['Ek kapsam (%87,2 hedef planında yok)']) + t['notes'] + [f'{a}: {b}' for a, b in t['flags']])]
def sort_in(t): return (WI.get(t['rc'], 99), t['assignee'] or '', t['key'])
def summary_formulas(r, a, b):
    if b < a: return
    ws.cell(r, 9).value = f'=IF(COUNT(I{a}:I{b})=0,"",MIN(I{a}:I{b}))'
    ws.cell(r, 10).value = f'=IF(COUNT(J{a}:J{b})=0,"",MAX(J{a}:J{b}))'
    ws.cell(r, 12).value = f'=SUM(L{a}:L{b})'
    ws.cell(r, 13).value = f'=SUM(M{a}:M{b})'
    ws.cell(r, 14).value = f'=IFERROR(SUMPRODUCT(L{a}:L{b},N{a}:N{b})/SUM(L{a}:L{b}),0)'

pulled = m['pulled']
def mark(r, t):
    if not t['scope'] and t['rc'] not in ('Backlog',):
        ws.cell(r, 2).fill = fill('FFE699')
def sub_block(label, ts, wbs, lvl, fillrow=None, hdrfill='EDEDED'):
    global row
    grow = row
    put(row, [wbs, None, f'▸ {label} ({len(ts)})', 'Özet', ts[0]['team']], bold=True, fillc=hdrfill, level=lvl); row += 1
    for k, t in enumerate(ts, 1):
        put(row, task_vals(t, f'{wbs}.{k}'), level=lvl + 1, color='808080' if t['done'] else None, fillc=fillrow)
        mark(row, t); PLAN_ROW[t['key']] = row; row += 1
    summary_formulas(grow, grow + 1, row - 1)
    ws.cell(grow, 8).value = ts[0]['rc'] if ts[0]['rc'] in ('Backlog', 'RC1 bulgusu') else f'=IF(COUNTIF(H{grow+1}:H{row-1},"RC*")=0,"Havuz","")'
for ti, team in enumerate(TEAMS, 2):
    tt = [t for t in tasks if t['team'] == team]
    if not tt: continue
    trow = row
    put(row, [str(ti), None, f"{TEAM_LABEL[team]} — {len(tt)} kayıt · {sum(1 for t in tt if t['type']=='Hata')} hata", 'Takım', team],
        bold=True, fillc=COL[team][1]); row += 1
    finds = sorted([t for t in tt if t['rc1_finding']], key=sort_in)
    backl = sorted([t for t in tt if t['backlog']], key=sort_in)
    main = [t for t in tt if not t['rc1_finding'] and not t['backlog']]
    gi = 0
    if finds:
        gi += 1; sub_block("RC1 test bulguları — düzeltme RC'si bekleniyor", finds, f'{ti}.{gi}', 1, hdrfill='FCE4D6')
    if team == 'EMS':
        groups = defaultdict(list)
        for t in main: groups[t['group'] or 'Board etiketi yok / board dışı'].append(t)
        def gkey(g):
            ts = groups[g]; act = [WI.get(t.get('start_rc'), 99) for t in ts if t.get('start_rc')]
            return (g.startswith('Board etiketi yok'), min(act) if act else 99, g)
        for g in sorted(groups, key=gkey):
            gi += 1
            lab = g
            if g in pulled:
                p = pulled[g]
            sub_block(lab, sorted(groups[g], key=sort_in), f'{ti}.{gi}', 1)
            if g in pulled:
                extra_ = (f" · İş gücü: mevcut {SHT['rem']:.1f} g → Aralık planı {SHT['plan']:.1f} g (düşen {SHT['drop']:.1f} g)" if g.startswith('Shared') and SHT else '')
                ws.cell(row - len(groups[g]) - 1, GEND + 1, f"Öne çekildi: {', '.join(p['clusters'])} sonunda {p['n']} iş birden bitiyor → grup başlangıcı {p['start']}" + extra_).font = F(color='C00000' if extra_ else '595959', bold=bool(extra_))
    else:
        for t in sorted(main, key=sort_in):
            gi += 1
            put(row, task_vals(t, f'{ti}.{gi}'), level=1, color='808080' if t['done'] else None)
            mark(row, t); PLAN_ROW[t['key']] = row; row += 1
    if backl:
        gi += 1; sub_block('Backlog — Aralık dışı', backl, f'{ti}.{gi}', 1, fillrow='FFC7CE', hdrfill='FF9999')
    # team row from Görevler data
    ws.cell(trow, 9).value = f'=IF(COUNTIFS(Görevler!$D$2:$D${TN},"{team}",Görevler!$J$2:$J${TN},">0")=0,"",_xlfn.MINIFS(Görevler!$J$2:$J${TN},Görevler!$D$2:$D${TN},"{team}"))'
    ws.cell(trow, 10).value = f'=IF(COUNTIFS(Görevler!$D$2:$D${TN},"{team}",Görevler!$K$2:$K${TN},">0")=0,"",_xlfn.MAXIFS(Görevler!$K$2:$K${TN},Görevler!$D$2:$D${TN},"{team}"))'
    ws.cell(trow, 12).value = f'=SUMIFS(Görevler!$L$2:$L${TN},Görevler!$D$2:$D${TN},"{team}")'
    ws.cell(trow, 13).value = f'=SUMIFS(Görevler!$M$2:$M${TN},Görevler!$D$2:$D${TN},"{team}")'
    ws.cell(trow, 14).value = f'=IFERROR(1-M{trow}/L{trow},0)'
# --- capacity activities
if ACTS:
    put(row, [str(len(TEAMS) + 2), None, 'Destek, koordinasyon ve kapasite tamamlama aktiviteleri', 'Başlık'], bold=True, fillc='D9E1F2'); row += 1
    grp = defaultdict(list)
    for a_ in ACTS: grp[(a_['team'], a_['p'], a_['text'])].append(a_)
    for k_, ((tm_, p_, tx_), lst) in enumerate(sorted(grp.items(), key=lambda kv: (TEAMS.index(kv[0][0]), kv[0][1])), 1):
        ws_ = sorted(lst, key=lambda a_: WI[a_['w']])
        pcts = ' · '.join(f"{a_['w']} %{100*a_['pct']:.0f}" for a_ in ws_)
        put(row, [f'{len(TEAMS)+2}.{k_}', None, tx_, 'Aktivite', tm_, p_, None, ws_[-1]['w'], MON[ws_[0]['w']], MON[ws_[-1]['w']] + dt.timedelta(days=4),
                  None, round(sum(a_['d'] for a_ in ws_), 2), round(sum(a_['d'] for a_ in ws_), 2), 0, 'Planlandı', None, None, None, None,
                  f'Kapasite payı: {pcts}'], level=1)
        row += 1
PLAN_END = row - 1

# Conditional-format Gantt
rng = f'{CL(G0)}5:{CL(GEND)}{PLAN_END}'
c0 = CL(G0)
d = f'{c0}$4'
wk = f'WEEKDAY({d},2)<6'
inbar = f'{d}>=$I5,{d}<=$J5'
rules = [
    (f'AND($D5="Kilometre taşı",{inbar})', '1F3864'),
    (f'AND($D5="Takım",ISNUMBER($I5),{inbar},{wk})', '595959'),
    (f'AND($D5="Özet",ISNUMBER($I5),{inbar},{wk})', '808080'),
    (f'AND($D5="Test (takvim)",{inbar},{wk})', '7F7F7F'),
]
for team in TEAMS:
    rules.append((f'AND($E5="{team}",$D5<>"Takım",$D5<>"Özet",$N5>=1,ISNUMBER($I5),{inbar},{wk})', COL[team][1]))
    rules.append((f'AND($E5="{team}",$D5<>"Takım",$D5<>"Özet",$D5<>"Test (takvim)",ISNUMBER($I5),{inbar},{wk})', COL[team][0]))
rules.append((f'WEEKDAY({d},2)>5', 'F2F2F2'))
rules.append((f'{d}=DATE(2026,11,30)', 'FCE4D6'))
for f_, c in rules:
    ws.conditional_formatting.add(rng, FormulaRule(formula=[f_], fill=fill(c), stopIfTrue=True))
ws.auto_filter.ref = f'A4:S{PLAN_END}'
for col_ in 'QRS': ws.column_dimensions[col_].hidden = True
ws.sheet_view.zoomScale = 85
ws.page_setup.orientation = 'landscape'; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr.fitToPage = True
ws.print_title_rows = '3:4'

# ================= Test sheet =================
ws = ws_test
ws['A1'] = 'Test planı — Destek ekibi · RC2 testi bu hafta (30 Kas–4 Ara) · RC3 testi 7 Ara Pazartesi kurulumla başlar'
ws['A1'].font = F(bold=True, size=13, color='1F3864')
ws['A2'] = ('Her RC\'nin işleri bir sonraki hafta Destek tarafından test edilir. Bu satırlar Plan\'da geliştirme satırı değildir; takvimi Haftalık takvim sayfasındadır, '
            'geliştirme satırı olarak sayılmaz. RC2 testi (bu hafta) atanmış haliyle: iş 0,5 g, hata 0,25 g. RC3–RC6 sürüm testleri (RC4, RC5, RC6 ve final haftaları) '
            'Fatma AKARSU (%60), Ahmet Numan ŞEKER (%75) ve Sakine Ayça ALPARSLAN (%80) kapasitelerini dolduracak şekilde dağıtıldı; kalem eforu = kişinin haftalık test kapasitesi / kalem sayısı. '
            'Vedat GÖKOĞLU bu haftalarda test desteği ve Destek ekibi koordinasyonunda (Haftalık takvim).')
ws['A2'].font = F(italic=True, color='595959'); ws['A2'].alignment = Alignment(wrap_text=True, vertical='top')
ws.merge_cells('A2:N2'); ws.row_dimensions[2].height = 36
TW = ['RC2', 'RC3', 'RC4', 'RC5', 'RC6', 'TEST']
TWL = {'RC2': 'RC1 testi\n23 Kas (geçmiş)', 'RC3': 'RC2 testi\n30 Kas · BU HAFTA', 'RC4': 'RC3 testi\n7 Ara', 'RC5': 'RC4 testi\n14 Ara',
       'RC6': 'RC5 testi\n21 Ara', 'TEST': 'RC6 testi\n28 Ara'}
header_row = 4
hdr = ['Test sorumlusu'] + [TWL[w] for w in TW] + ['Toplam']
for i, h in enumerate(hdr, 1):
    c = ws.cell(header_row, i, h); c.font = HDR_FONT; c.fill = fill('C00000') if h.startswith('RC2 testi') else HDR_FILL
    c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
ws.row_dimensions[header_row].height = 30
TESTERS = ['Ahmet Numan ŞEKER', 'Fatma AKARSU', 'Sakine Ayça ALPARSLAN', 'Vedat GÖKOĞLU']
for i, p in enumerate(TESTERS, header_row + 1):
    ws.cell(i, 1, p).font = F(bold=True)
    for j, w in enumerate(TW, 2):
        c = ws.cell(i, j, f'=SUMIFS(Görevler!$V$2:$V${TN},Görevler!$U$2:$U${TN},$A{i},Görevler!$T$2:$T${TN},"{w}")')
        c.number_format = '0.00 "g"'; c.font = F()
    c = ws.cell(i, len(TW) + 2, f'=SUM(B{i}:{CL(len(TW)+1)}{i})'); c.number_format = '0.00 "g"'; c.font = F(bold=True)
tot = header_row + len(TESTERS) + 1
ws.cell(tot, 1, 'Toplam (iş sayısı)').font = F(bold=True)
for j, w in enumerate(TW, 2):
    c = ws.cell(tot, j, f'=COUNTIF(Görevler!$T$2:$T${TN},"{w}")'); c.font = F(bold=True)
start = tot + 2
cols = ['Test haftası', 'Test edilen RC', 'Jira', 'İş', 'Tür', 'Takım', 'Geliştiren', 'Test sorumlusu', 'Test başl.', 'Test bitiş',
        'Test eforu (g)', 'Jira durumu', 'Board durumu', 'Test durumu', 'Not']
for i, h in enumerate(cols, 1):
    c = ws.cell(start, i, h); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = Alignment(horizontal='center', wrap_text=True)
widths = [16, 9, 10, 44, 6, 8, 18, 20, 9, 9, 8, 11, 11, 26, 40]
for i, w in enumerate(widths, 1): ws.column_dimensions[CL(i)].width = w
r = start + 1
TS = {'Test geçti': 'C6EFCE', 'Testte': 'FFEB9C', 'Test bekliyor': 'DDEBF7', 'Geliştirme sürüyor – testte doğrulanacak': 'F8CBAD'}
order_tests = sorted(tests, key=lambda x: (TW.index(x['week']) if x['week'] != 'RC3' else -1, x['tester'], x['key']))
for w in ['RC3'] + [x for x in TW if x != 'RC3']:
    rows_ = [x for x in order_tests if x['week'] == w]
    if not rows_: continue
    lab = TWL[w].replace('\n', ' · ')
    c = ws.cell(r, 1, f"{lab} — {len(rows_)} iş · {sum(x['eff'] for x in rows_):.2f} g")
    c.font = F(bold=True, color='FFFFFF');
    for j in range(1, 16): ws.cell(r, j).fill = fill('C00000' if w == 'RC3' else '2F5597')
    r += 1
    for x in rows_:
        vals = [TWL[x['week']].split('\n')[0], x['rc'], x['key'], x['summary'], x['type'], x['team'], x['dev'], x['tester'],
                D.fromisoformat(x['start']), D.fromisoformat(x['end']), x['eff'], x['jstatus'], x['bstatus'], x['tstatus'], x['note']]
        for j, v in enumerate(vals, 1):
            c = ws.cell(r, j, v); c.font = F(); c.border = BORDER
        ws.cell(r, 9).number_format = ws.cell(r, 10).number_format = 'dd.mm'
        if x['tstatus'] in TS: ws.cell(r, 14).fill = fill(TS[x['tstatus']])
        if w != 'RC3': ws.row_dimensions[r].outline_level = 1
        r += 1
ws.freeze_panes = ws.cell(start + 1, 4)
ws.auto_filter.ref = f'A{start}:O{r-1}'

# ================= Kişi yükü =================
ws = ws_load
LW = ['RC3', 'RC4', 'RC5', 'RC6', 'TEST']
ws['A1'] = 'Kişi yükü — yük / kapasite (gün) · geliştirme + test · bu haftadan itibaren'
ws['A1'].font = F(bold=True, size=13, color='1F3864')
ws['A2'] = 'Yeşil: %95 altı · sarı: %95–100 · turuncu: %100–150 (fazla mesai) · kırmızı: %150 üstü (iş gücü eksik). Formüller Yük, Kaynaklar ve RC takvimi sayfalarından hesaplanır.'
ws['A2'].font = F(italic=True, color='595959')
ws.cell(4, 1, 'Takım'); ws.cell(4, 2, 'Kişi'); ws.cell(4, 3, 'Rol')
for i, w in enumerate(LW):
    c = 4 + i * 3
    ws.merge_cells(start_row=3, start_column=c, end_row=3, end_column=c + 2)
    ws.cell(3, c, {'RC3': 'RC3 · 30 Kas (bu hafta)', 'TEST': 'Final test · 28 Ara'}.get(w, f'{w} · {tr(MON[w])}'))
    ws.cell(4, c, 'Yük'); ws.cell(4, c + 1, 'Kap.'); ws.cell(4, c + 2, 'Doluluk')
TC = 4 + len(LW) * 3
ws.cell(4, TC, 'Toplam yük'); ws.cell(4, TC + 1, 'Toplam kap.'); ws.cell(4, TC + 2, 'Doluluk')
for rr in (3, 4):
    for c in range(1, TC + 3):
        cell = ws.cell(rr, c); cell.font = HDR_FONT; cell.fill = HDR_FILL; cell.alignment = Alignment(horizontal='center', wrap_text=True)
ws.column_dimensions['A'].width = 9; ws.column_dimensions['B'].width = 22; ws.column_dimensions['C'].width = 22
for c in range(4, TC + 3): ws.column_dimensions[CL(c)].width = 7.5
r = 5
team_rows = {}
for team in TEAMS:
    people = [x for x in res if x[1] == team]
    a = r
    for p in people:
        ri = 2 + res.index(p)
        ws.cell(r, 1, team).font = F(); ws.cell(r, 2, p[0]).font = F(bold=True); ws.cell(r, 3, p[2]).font = F()
        for i, w in enumerate(LW):
            c = 4 + i * 3; wr = 2 + WEEKS.index(w)
            ws.cell(r, c, f'=SUMIFS(Yük!$F$2:$F${YN},Yük!$A$2:$A${YN},$B{r},Yük!$C$2:$C${YN},"{w}")')
            ws.cell(r, c + 1, f'=Kaynaklar!$D${ri}*\'RC takvimi\'!$I${wr}*Kaynaklar!${WCOL[w]}${ri}')
            ws.cell(r, c + 2, f'=IFERROR({CL(c)}{r}/{CL(c+1)}{r},0)')
        ws.cell(r, TC, '=' + '+'.join(f'{CL(4+i*3)}{r}' for i in range(len(LW))))
        ws.cell(r, TC + 1, '=' + '+'.join(f'{CL(5+i*3)}{r}' for i in range(len(LW))))
        ws.cell(r, TC + 2, f'=IFERROR({CL(TC)}{r}/{CL(TC+1)}{r},0)')
        r += 1
    b = r - 1
    ws.cell(r, 2, f'{team} toplamı').font = F(bold=True)
    for c in range(4, TC + 3):
        col = CL(c)
        hdr_ = ws.cell(4, c).value
        if hdr_ == 'Doluluk': ws.cell(r, c, f'=IFERROR({CL(c-2)}{r}/{CL(c-1)}{r},0)')
        else: ws.cell(r, c, f'=SUM({col}{a}:{col}{b})')
    for c in range(1, TC + 3): ws.cell(r, c).fill = fill('EDEDED'); ws.cell(r, c).font = F(bold=True)
    team_rows[team] = r
    r += 1
LEND = r - 1
for rr in range(5, LEND + 1):
    for c in range(4, TC + 3):
        cell = ws.cell(rr, c)
        if not cell.font.bold: cell.font = F()
        cell.number_format = '0%' if ws.cell(4, c).value == 'Doluluk' else '0.0'
for i in range(len(LW) + 1):
    c = CL(6 + i * 3)
    rg = f'{c}5:{c}{LEND}'
    ws.conditional_formatting.add(rg, FormulaRule(formula=[f'{c}5>1.5'], fill=fill('FF7C80'), stopIfTrue=True))
    ws.conditional_formatting.add(rg, FormulaRule(formula=[f'{c}5>1'], fill=fill('F8CBAD'), stopIfTrue=True))
    ws.conditional_formatting.add(rg, FormulaRule(formula=[f'{c}5>=0.95'], fill=fill('FFEB9C'), stopIfTrue=True))
    ws.conditional_formatting.add(rg, FormulaRule(formula=[f'AND(ISNUMBER({c}5),{c}5>0)'], fill=fill('C6EFCE'), stopIfTrue=True))
ws.freeze_panes = 'D5'

# ================= Kontrol =================
ws = ws_ctrl
ws['A1'] = 'Kontrol listesi'; ws['A1'].font = F(bold=True, size=13, color='1F3864')
ws['A2'] = 'Hazırlık anındaki (30.11.2026) durum. Kapasite satırları sabit değerdir; güncel doluluk için Kişi yükü sayfasına bakın.'
ws['A2'].font = F(italic=True, color='595959')
header(ws, 4, ['Konu', 'Jira / kişi', 'İş', 'Takım', 'RC', 'Ayrıntı'], [30, 22, 46, 9, 8, 60])
items = []
L = defaultdict(float)
for p, team, w, k, key, dd in load: L[(p, w)] += dd
cap = {x[0]: x[3] for x in res}
for (p, w), v in sorted(L.items(), key=lambda kv: (LW.index(kv[0][1]), -kv[1])):
    c = cap.get(p, 5) * (0.8 if w == 'TEST' else 1) * AV.get((p, w), 1)
    if v > c + 0.01:
        items.append(('Kapasite aşımı' + (' (en yüksek yükün üstü)' if v > 1.5 * c else ''), p, '', next((x[1] for x in res if x[0] == p), ''), w,
                      f'{v:.1f} / {c:.1f} g · %{100*v/c:.0f}' if c else f'{v:.1f} g · izinli'))
for a_, p_, d_ in m.get('phase_notes', []):
    items.append((a_, p_, '', 'EMS', 'RC3–RC6', d_))
for g, p in pulled.items():
    items.append(('Grup başlangıcı öne çekildi', g, '', 'EMS', p['start'],
                  f"{', '.join(p['clusters'])} sonunda {p['n']} iş birden bitiyor (>3) → tüm grup {p['start']} haftasından başlatıldı; kalan efor haftalara yayıldı"))
for t in sorted(tasks, key=order_key):
    for a, b in t['flags']:
        items.append((a, t['key'], t['summary'], t['team'], t['rc'], b))
    if t['rc'] == 'RC2' and not t['done']:
        items.append(('RC2 bitmedi → RC2 testine dahil', t['key'], t['summary'], t['team'], 'RC2', f"{t['status']} · kalan {t['remaining'] or 0} g bu haftaya yazıldı"))
for r_ in m['removed']:
    items.append(('Aralık filtresinde yok → plandan çıkarıldı', r_['key'], r_['summary'], r_['team'], r_['end'] or 'Havuz',
                  f"Sadece Ek4'te vardı (Ek4 RC: {r_['end'] or 'Havuz'}); güncel Jira Aralık dışa aktarımında yok"))
for it_ in POC:
    if it_.get('rc') == 'Havuz' and it_['poc'] != 'Karşılandı':
        items.append(('PoC kalemi havuzda (Aralık skoruna katkı yok)', it_['keys'][0], f"{it_['no']} · {it_['title']}", '', 'Havuz',
                      f"{it_['onem']} · ağırlık {it_['w']} · PoC: {it_['poc']}"))
for t in sorted(tasks, key=order_key):
    if t['rc'] == 'RC1 bulgusu':
        items.append(('RC1 bulgusu – düzeltme RC\'si bekleniyor', t['key'], t['summary'], t['team'], t['rc'], f"{t['status']} · {t['assignee']}"))
    if t['rc'] == 'Backlog':
        items.append(('Backlog\'a alındı', t['key'], t['summary'], t['team'], 'Backlog', f"{t['status']} · {t['assignee']}"))
    if t['scope'] and t['rc'] not in WEEKS:
        items.append(('Hedef kapsamda ama Aralık planında yok', t['key'], t['summary'], t['team'], t['rc'], f"{t['status']} · {t['assignee']} · %87,2 için gerekli"))
prio = ['Kapasite', 'Spam grubu', 'Shared mailbox faz', 'Hedef kapsamda', 'PoC', 'RC1 bulgusu', 'Backlog', 'Grup', 'RC2 bitmedi', 'RC2 testinden', 'Jira RC', 'Sorumlu', 'Tahmin', 'Aralık filtresinde']
items.sort(key=lambda x: next((i for i, p in enumerate(prio) if x[0].startswith(p)), 99))
for i, it in enumerate(items, 5):
    for j, v in enumerate(it, 1):
        c = ws.cell(i, j, v); c.font = F(); c.border = BORDER
    if it[0].startswith('Kapasite'): ws.cell(i, 1).fill = fill('FF7C80' if 'üstü' in it[0] else 'F8CBAD')
ws.auto_filter.ref = f'A4:F{4+len(items)}'; ws.freeze_panes = 'A5'

# ================= PoC kalemleri =================
ws = ws_poc
ws['A1'] = 'PoC test kalemleri — güncel PoC skoru hesabı'
ws['A1'].font = F(bold=True, size=13, color='1F3864')
ws['A2'] = ('Ağırlık ve PoC sonucu GİB PoC test prosedüründen (238 kalem). Güncel karşılanma, bağlı Jira işinin bugünkü durumundan formülle gelir '
            '(oranlar İlerleme sayfasında: kapatıldı / mutabık %100 · testte %50 · geliştirmede %25). Güncel puan = MAX(PoC puanı, güncel karşılanma). '
            'Mavi sütun (Değerlendirme dışı) düzenlenebilir.')
ws['A2'].font = F(italic=True, color='595959'); ws['A2'].alignment = Alignment(wrap_text=True, vertical='top')
ws.merge_cells('A2:Q2'); ws.row_dimensions[2].height = 30
PH = ['Test No', 'Alan', 'Önem', 'Ağırlık', 'Başlık', 'PoC sonucu', 'PoC puanı', 'PoC\'de değerlendirildi', 'Jira',
      'Değerlendirme dışı (Jira etiketi)', 'Plan RC', 'Jira / board durumu', 'Güncel karşılanma', 'Güncel puan',
      'Değerlendirilen ağırlık', 'Ağırlıklı puan', 'Hedef kapsamda (%87,2)']
for i, h in enumerate(PH, 1):
    c = ws.cell(4, i, h); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
for i, w_ in enumerate([8, 26, 13, 7, 44, 15, 7, 9, 10, 11, 9, 16, 10, 8, 10, 9, 10], 1): ws.column_dimensions[CL(i)].width = w_
ws.row_dimensions[4].height = 42
P0 = 5
GT = lambda col, r: f'IFERROR(INDEX(Görevler!${col}$2:${col}${TN},MATCH(I{r},Görevler!$A$2:$A${TN},0)),"")'
for k, it in enumerate(POC):
    r = P0 + k
    title = it.get('title') or it['adim'].split('.')[0][:80]
    vals = [it['no'], it['alan'], it['onem'], it['w'], title, it['poc'],
            f'=IF(F{r}="Karşılandı",1,IF(F{r}="Kısmen karşılandı",0.5,0))',
            f'=IF(OR(F{r}="Karşılandı",F{r}="Kısmen karşılandı",F{r}="Karşılanmadı"),1,0)',
            it['keys'][0] if it['keys'] else None,
            'Evet' if 'değerlendirme_dışı' in it['labels'] else 'Hayır',
            f'=IF(I{r}="","Takip dışı",IFERROR(INDEX(Görevler!$H$2:$H${TN},MATCH(I{r},Görevler!$A$2:$A${TN},0)),"Plan dışı"))',
            f'=IF(I{r}="","",{GT("O", r)})',
            f'=IF(I{r}="",0,N({GT("AC", r)}))',
            f'=IF(J{r}="Evet","",IF(M{r}>0,MAX(G{r},M{r}),IF(H{r}=1,G{r},"")))',
            f'=IF(N{r}="",0,D{r})',
            f'=IF(N{r}="",0,D{r}*N{r})',
            f'=IF(I{r}="","Hayır",IFERROR(INDEX(Görevler!$AB$2:$AB${TN},MATCH(I{r},Görevler!$A$2:$A${TN},0)),"Hayır"))']
    for j, v in enumerate(vals, 1):
        c = ws.cell(r, j, v); c.font = F(color='0000FF') if j == 10 else F(); c.border = BORDER
    ws.cell(r, 13).number_format = '0%'; ws.cell(r, 14).number_format = '0.00'
PN = P0 + len(POC) - 1
ws.freeze_panes = 'B5'; ws.auto_filter.ref = f'A4:Q{PN}'
ws.conditional_formatting.add(f'M5:M{PN}', FormulaRule(formula=['M5>=1'], fill=fill('C6EFCE'), stopIfTrue=True))
ws.conditional_formatting.add(f'M5:M{PN}', FormulaRule(formula=['M5>=0.5'], fill=fill('FFEB9C'), stopIfTrue=True))
ws.conditional_formatting.add(f'M5:M{PN}', FormulaRule(formula=['M5>0'], fill=fill('FCE4D6'), stopIfTrue=True))
PR = lambda col: f"'PoC kalemleri'!${col}${P0}:${col}${PN}"

# ================= İlerleme =================
ws = ws_prog
ws['A1'] = 'Güncel PoC skoru ve genel ilerleme'; ws['A1'].font = F(bold=True, size=14, color='1F3864')
ws['A2'] = 'PoC skoru bugünkü Jira / EMS Board durumuna göre hesaplanır (projeksiyon yok). Sarı hücreler girdi.'
ws['A2'].font = F(italic=True, color='595959')
ws['A3'] = 'Aralık sonu PoC skoru hedefi'; ws['A3'].font = F(bold=True)
c = ws['C3']; c.value = 0.872; c.number_format = '0.0%'; c.font = F(bold=True, color='0000FF'); c.fill = fill('FFFF00')
ws['A5'] = 'Güncel PoC skoru (30.11.2026)'; ws['A5'].font = F(bold=True, size=12)
c = ws['C5']; c.value = f"=IFERROR(SUM({PR('P')})/SUM({PR('O')}),0)"; c.number_format = '0.0%'; c.font = F(bold=True, size=14, color='1F3864')
ws['A6'] = 'Hedefe kalan'; ws['A6'].font = F(bold=True)
c = ws['C6']; c.value = '=C5-C3'; c.number_format = '+0.0%;-0.0%;0.0%'; c.font = F(bold=True, color='C00000')
ws['A7'] = 'Başlangıç (PoC raporu)'; ws['A7'].font = F()
c = ws['C7']; c.value = (f"=IFERROR(SUMPRODUCT({PR('D')}*({PR('J')}<>\"Evet\")*{PR('H')}*{PR('G')})/"
                         f"SUMPRODUCT({PR('D')}*({PR('J')}<>\"Evet\")*{PR('H')}),0)"); c.number_format = '0.0%'; c.font = F()
for c_ in ('C5', 'C6', 'C7'): ws[c_].alignment = Alignment(horizontal='right')
ws['A9'] = 'Karşılanma kuralı (bağlı Jira işinin durumu)'; ws['A9'].font = F(bold=True, size=11)
hdr = ['Durum', '', 'Oran', 'PoC kalemi', 'Ağırlık']
for i, h in enumerate(hdr, 1):
    if h: c = ws.cell(10, i, h); c.font = HDR_FONT; c.fill = HDR_FILL
rules_ = [('Test edilip kapatıldı (Jira Closed) · müşteri ile mutabık kapatıldı', 1.0),
          ('Geliştirme tamamlandı / testte (Jira Resolved, Testing · board Tamamlandı)', 0.5),
          ('Geliştirmede (Devam, İncelemede · bu haftanın RC3 işleri)', 0.25),
          ('Başlanmadı → PoC sonucu korunur', 0.0)]
for k, (lab_, v) in enumerate(rules_):
    r = 11 + k
    ws.cell(r, 1, lab_).font = F()
    c = ws.cell(r, 3, v); c.number_format = '0%'; c.font = F(bold=True, color='0000FF'); c.fill = fill('FFFF00')
    if v > 0:
        ws.cell(r, 4, f"=COUNTIFS({PR('M')},C{r},{PR('J')},\"<>Evet\")")
        ws.cell(r, 5, f"=SUMIFS({PR('D')},{PR('M')},C{r},{PR('J')},\"<>Evet\")")
    else:
        ws.cell(r, 4, f"=COUNTIFS({PR('M')},0,{PR('J')},\"<>Evet\")")
        ws.cell(r, 5, f"=SUMIFS({PR('D')},{PR('M')},0,{PR('J')},\"<>Evet\")")
    for col in (4, 5): ws.cell(r, col).font = F()
ws.cell(15, 1, 'Toplam').font = F(bold=True)
ws.cell(15, 4, '=SUM(D11:D14)').font = F(bold=True); ws.cell(15, 5, '=SUM(E11:E14)').font = F(bold=True)
ws.cell(16, 1, 'Takip dışı kalemler ve başlanmamış işler PoC raporundaki sonucuyla sayılır; Test edilemedi / Üreticiye sorulacak / Değerlendirme dışı paydaya girmez.').font = F(italic=True, color='808080')
# genel ilerleme
ws.cell(18, 1, 'Genel ilerleme (Aralık kapsamı RC1–RC6, plan)').font = F(bold=True, size=11)
IH = ['Nokta', 'RC sırası', 'Tarih', 'Genel ilerleme (iş %)', 'Genel ilerleme (efor %)']
for i, h in enumerate(IH, 1):
    c = ws.cell(19, i, h); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
ws.row_dimensions[19].height = 30
GA, GL_, GO = f'Görevler!$AA$2:$AA${TN}', f'Görevler!$L$2:$L${TN}', f'Görevler!$O$2:$O${TN}'
for i, w in enumerate(WEEKS[:-1]):
    r = 20 + i
    ws.cell(r, 1, f'{w} sonu (yayın {tr(rel(w)[0])}–{tr(rel(w)[1])})' + (' · bu hafta' if w == 'RC3' else ''))
    ws.cell(r, 2, i + 1); ws.cell(r, 3, rel(w)[1])
    ws.cell(r, 4, f'=IFERROR(COUNTIFS({GA},"<="&B{r})/COUNTIFS({GA},"<=6"),0)')
    ws.cell(r, 5, f'=IFERROR(SUMIFS({GL_},{GA},"<="&B{r})/SUMIFS({GL_},{GA},"<=6"),0)')
r = 26
ws.cell(r, 1, 'Bugün (30 Kas) · gerçekleşen')
ws.cell(r, 4, f'=IFERROR((COUNTIFS({GA},"<=6",{GO},"Tamamlandı")+COUNTIFS({GA},"<=6",{GO},"Mutabık – kapatıldı"))/COUNTIFS({GA},"<=6"),0)')
ws.cell(r, 5, f'=IFERROR(SUMPRODUCT({GL_},Görevler!$N$2:$N${TN},--({GA}<=6))/SUMIFS({GL_},{GA},"<=6"),0)')
for r in range(20, 27):
    for col in range(1, 6):
        c = ws.cell(r, col); c.font = F(bold=(r in (22, 26))); c.border = BORDER
        if col in (4, 5): c.number_format = '0.0%'
        if col == 3: c.number_format = 'dd.mm.yyyy'
    if r == 22:
        for col in range(1, 6): ws.cell(r, col).fill = fill('FCE4D6')
for i, w_ in enumerate([62, 8, 11, 12, 12], 1): ws.column_dimensions[CL(i)].width = w_

# ================= Kapsam =================
ws = ws_scope
SC = lambda col: f'Görevler!${col}$2:${col}${TN}'
ws['A1'] = '%87,2 hedef planı ile mevcut plan — kapsam karşılaştırması'; ws['A1'].font = F(bold=True, size=14, color='1F3864')
ws['A2'] = ('Hedef planı: kullanıcının verdiği 128 iş (30.11.2026). Bu 128 işin tamamı teslim edilirse PoC skoru %87,2 olur. '
            'Mevcut planda bu listenin dışında kalan işler "ek kapsam" sayıldı; Plan sayfasında Jira hücresi sarı.')
ws['A2'].font = F(italic=True, color='595959')
rows_ = [
    ('Hedef kapsamdaki iş', f'=COUNTIF({SC("AB")},"Evet")', '0'),
    ('  → Aralık planında (RC1–RC6)', f'=COUNTIFS({SC("AB")},"Evet",{SC("AA")},"<=6")', '0'),
    ('  → Aralık planı dışında (havuz)', f'=COUNTIFS({SC("AB")},"Evet",{SC("AA")},">6")', '0'),
    ('Ek kapsam: planda olup hedef listede olmayan', f'=COUNTIFS({SC("AB")},"Hayır",{SC("AA")},"<=6")', '0'),
    ('  → test bulgusu düzeltmesi (hata)', f'=COUNTIFS({SC("AB")},"Hayır",{SC("AA")},"<=6",{SC("C")},"Hata")', '0'),
    ('  → ek geliştirme (iş)', f'=COUNTIFS({SC("AB")},"Hayır",{SC("AA")},"<=6",{SC("C")},"<>Hata")', '0'),
    ('  → bunlardan açık olan', f'=COUNTIFS({SC("AB")},"Hayır",{SC("AA")},"<=6",{SC("O")},"<>Tamamlandı")', '0'),
    ('Hedef kapsamın kalan eforu (g)', f'=SUMIFS({SC("M")},{SC("AB")},"Evet",{SC("AA")},"<=6")', '0.0'),
    ('Ek kapsamın kalan eforu (g)', f'=SUMIFS({SC("M")},{SC("AB")},"Hayır",{SC("AA")},"<=6")', '0.0'),
    ('Güncel PoC skoru', '=İlerleme!$C$5', '0.0%'),
    ('Hedef', '=İlerleme!$C$3', '0.0%'),
]
for i, (lab_, f_, nf) in enumerate(rows_, 4):
    ws.cell(i, 1, lab_).font = F(bold=not lab_.startswith('  '))
    c = ws.cell(i, 3, f_); c.number_format = nf; c.font = F(bold=True)
ws.column_dimensions['A'].width = 44; ws.column_dimensions['B'].width = 2; ws.column_dimensions['C'].width = 11
r = 4 + len(rows_) + 1
# table: scope items not in December plan
pocmap = defaultdict(list)
for it_ in POC:
    for k_ in it_['keys']: pocmap[k_].append(it_)
def poc_txt(k):
    return '; '.join(f"{x['no']} ({x['onem']}, a{x['w']}, {x['poc']})" for x in pocmap.get(k, []))
ws.cell(r, 1, 'A) %87,2 listesinde olup geliştirme planında olmayan 6 madde — müşteri ile mutabık kalınarak kapatıldı (PoC\'de karşılandı)').font = F(bold=True, size=11, color='375623'); r += 1
H1 = ['Jira', 'İş', 'Takım', 'Sorumlu', 'Plan RC', 'Durum', 'PoC test kalemi', 'Not']
for i, h in enumerate(H1, 1):
    c = ws.cell(r, i + 3, h); c.font = HDR_FONT; c.fill = fill('375623')
r += 1
for t in sorted(tasks, key=order_key):
    if t.get('mutabik'):
        for i, v in enumerate([t['key'], t['summary'], t['team'], t['assignee'], t['rc'], t['status'], poc_txt(t['key']), '; '.join(t['notes'])], 1):
            c = ws.cell(r, i + 3, v); c.font = F(); c.border = BORDER; c.fill = fill('E2EFDA')
        r += 1
r += 1
ws.cell(r, 1, 'B) Ek kapsam — %87,2 hedef planında olmayan ama Aralık planına girmiş işler').font = F(bold=True, size=11); r += 1
H2 = ['Jira', 'İş', 'Tür', 'Takım', 'Sorumlu', 'RC', 'Durum', 'Kalan (g)', 'Kategori', 'Board grubu', 'PoC test kalemi']
for i, h in enumerate(H2, 1):
    c = ws.cell(r, i + 3, h); c.font = HDR_FONT; c.fill = HDR_FILL
r += 1
def cat(t):
    if t['done']: return 'Tamamlandı (RC1/RC2)'
    if t['type'] == 'Hata': return 'Test bulgusu düzeltmesi'
    return 'Ek geliştirme (board)' if t['board_status'] else 'Ek geliştirme'
extras = [t for t in tasks if not t['scope'] and t['rc'] in WEEKS]
for t in extras: pass
extras.sort(key=lambda t: (['Ek geliştirme (board)', 'Ek geliştirme', 'Test bulgusu düzeltmesi', 'Tamamlandı (RC1/RC2)'].index(cat(t)), WI[t['rc']], t['key']))
for t in extras:
    vals = [t['key'], t['summary'], t['type'], t['team'], t['assignee'], t['rc'], t['status'], t['remaining'], cat(t), t['group'], poc_txt(t['key'])]
    for i, v in enumerate(vals, 1):
        c = ws.cell(r, i + 3, v); c.font = F(color='808080' if t['done'] else None); c.border = BORDER
        if i == 9 and cat(t).startswith('Ek geliştirme'): c.fill = fill('FFE699')
    ws.cell(r, 11).number_format = '0.0;-0.0;-'
    r += 1
if SHT:
    r += 1
    ws.cell(r, 1, 'C) Shared mailbox iş gücü — mevcut efor, Aralık planı ve düşürülen').font = F(bold=True, size=11, color='C00000'); r += 1
    for i, h in enumerate(['Jira', 'İş', 'Mevcut kalan efor (g)', 'Aralık planı (g)', 'Düşen (g)', 'Not'], 1):
        c = ws.cell(r, i + 3, h); c.font = HDR_FONT; c.fill = fill('C00000')
    r += 1; a_ = r
    for x in m['shared_items']:
        vals = [x['key'], x['summary'], x['rem'], x['plan'], f'={CL(6)}{r}-{CL(7)}{r}' if x['rem'] is not None else None,
                'Tahmin yok' if x['rem'] is None else ('30 g → 20 g düşürüldü (30.11.2026)' if x['drop'] else 'Tahmin korundu')]
        for i, v in enumerate(vals, 1):
            c = ws.cell(r, i + 3, v); c.font = F(); c.border = BORDER
            if i in (3, 4, 5): c.number_format = '0.0'
        r += 1
    ws.cell(r, 4, 'Toplam').font = F(bold=True)
    for col in (6, 7, 8):
        c = ws.cell(r, col, f'=SUM({CL(col)}{a_}:{CL(col)}{r-1})'); c.font = F(bold=True); c.number_format = '0.0'
    ws.cell(r, 9, f'=IFERROR(H{r}/F{r},0)').number_format = '"düşüş "0%'; ws.cell(r, 9).font = F(bold=True, color='C00000')
    r += 1
    sa_ = m.get('shared_alloc', {})
    ws.cell(r, 4, ('Haftalık dağılım (Berat DALSUNA): ' + ' · '.join(f'{w} {v:.1f} g' for w, v in sa_.items()) +
                   ' · %85 geliştirme RC3–RC5 (Berat\'ın toplam yükü eşitlendi), %15 RC6 test ve eksik kapatma · Berat kapasite üstünde (over-kontenjan)')).font = F(italic=True, color='595959')
for col_, w_ in zip('DEFGHIJKLMN', [11, 46, 8, 9, 18, 8, 12, 9, 22, 26, 36]): ws.column_dimensions[col_].width = w_
ws.freeze_panes = 'A4'

# ================= Haftalık takvim =================
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
ws = ws_week
ws['A1'] = 'Haftalık takvim — kim hangi hafta ne yapıyor (geliştirme + test + destek)'; ws['A1'].font = F(bold=True, size=14, color='1F3864')
ws['A2'] = ('■ iş grubu (board etiketi) · • açık iş · ✓ tamamlandı · → sonraki haftaya devam · ▶ Destek testi · ◆ destek / koordinasyon aktivitesi. '
            'Gruplar başladıkları haftada ayrıntılı, sonraki haftalarda faz özeti olarak yazılır. Renk: yük/kapasite (yeşil < %95 · sarı ≤ %100 · turuncu ≤ %150 · kırmızı > %150). Geçmiş haftalar gri.')
ws['A2'].font = F(italic=True, color='595959')
WK = WEEKS
ws.column_dimensions['A'].width = 9; ws.column_dimensions['B'].width = 19
for i, w in enumerate(WK):
    ws.column_dimensions[CL(3 + i)].width = 44
    lab = {'TEST': 'Final test · 28 Ara–1 Oca'}.get(w, f"{w} · {tr(MON[w])}–{tr(MON[w]+dt.timedelta(days=4))}") + (' · BU HAFTA' if w == 'RC3' else '')
    c = ws.cell(4, 3 + i, lab); c.font = HDR_FONT; c.fill = fill('C00000') if w == 'RC3' else HDR_FILL; c.alignment = Alignment(horizontal='center')
for j, h in enumerate(['Takım', 'Kişi'], 1):
    c = ws.cell(4, j, h); c.font = HDR_FONT; c.fill = HDR_FILL
def test_lbl(w):
    if WI[w] == 0: return '—'
    base_ = f"▶ {WK[WI[w]-1]} sürüm testleri · Pzt kurulum · {tcount[w]} iş"
    return base_ + (' · Fatma / Numan / Sakine' if w in ('RC4', 'RC5', 'RC6', 'TEST') else '')
info = [('◆ Yayın', lambda w: f"◆ {w} yayını · {tr(rel(w)[0])}–{tr(rel(w)[1])}" if w != 'TEST' else '◆ Hedef: 31 Ara'), ('▶ Test', test_lbl)]
r = 5
for lab_, fn in info:
    ws.cell(r, 2, lab_).font = F(bold=True)
    for i, w in enumerate(WK):
        c = ws.cell(r, 3 + i, fn(w)); c.font = F(bold=True, color='1F3864'); c.fill = fill('D9E1F2')
    r += 1
ws.cell(r, 2, 'Genel ilerleme (plan, efor)').font = F(bold=True)
for i, w in enumerate(WK):
    src = 20 + i if w != 'TEST' else 25
    c = ws.cell(r, 3 + i, f'=İlerleme!E{src}'); c.number_format = '"İlerleme "0%'; c.font = F(); c.fill = fill('EDE7F6')
r += 2
ws.freeze_panes = 'C5'
SPAM_G, SH_G = 'Spam ve zararlı yazılım', 'Shared mailbox / klasör paylaşımı'
spam_keys = {t['key'] for t in tasks if t['group'] == SPAM_G and t['assignee'] == 'İlker BALTACI' and t['rc'] in ('RC2', 'RC3', 'RC4', 'RC5') and not t['done']}
sh_keys = {t['key'] for t in tasks if t['group'] == SH_G and t['assignee'] == 'Berat DALSUNA' and not t['done']}
SA, SHA = m.get('spam_alloc', {}), m.get('shared_alloc', {})
by_person = defaultdict(lambda: defaultdict(list))
for t in tasks:
    if t['rc'] not in WK or not t['assignee'] or t['key'] in spam_keys or t['key'] in sh_keys: continue
    if t['done']:
        by_person[t['assignee']][t['rc']].append(('✓', t)); continue
    ws_ = WK[WI[t['start_rc']]:WI[t['rc']] + 1]
    if WI[t['rc']] < WI['RC3']: ws_ = [t['rc'], 'RC3']
    for w in ws_:
        sym = '→' if WI[w] < WI[t['rc']] else ('↪' if WI[w] > WI[t['rc']] else '•')
        by_person[t['assignee']][w].append((sym, t))
tests_by = defaultdict(list)
for x in tests: tests_by[(x['tester'], x['week'])].append(x)
acts_by = defaultdict(list)
for a_ in ACTS: acts_by[(a_['p'], a_['w'])].append(a_)
# multi-week groups per person -> detail at first week, summary afterwards
gweeks = defaultdict(set); gcount = defaultdict(set)
for p_, wd in by_person.items():
    for w, lst in wd.items():
        for sym, t in lst:
            if t['group'] and sym != '✓': gweeks[(p_, t['group'])].add(w); gcount[(p_, t['group'])].add(t['key'])
def t_line(sym, t):
    rem = f" · {t['remaining']:.1f} g" if (t['remaining'] and sym != '✓') else ''
    extra = f" (→{t['rc']})" if sym == '→' else (" (RC2'den)" if sym == '↪' else '')
    return f"{sym} {t['key']} {t['summary'][:34]}{rem}{extra}"
def cell_lines(p, w):
    out = []  # (text, style)
    capx = BASE_CAP.get(p, 5) * (0.8 if w == 'TEST' else 1) * AV.get((p, w), 1)
    ld = L.get((p, w), 0)
    if AV.get((p, w), 1) == 0:
        out.append(('İZİN', 'red'))
    elif WI[w] >= WI['RC3'] and ld:
        out.append((f'Yük {ld:.1f} / {capx:.1f} g (%{100*ld/capx:.0f})' if capx else f'Yük {ld:.1f} g', 'b'))
    # custom: spam
    if p == 'İlker BALTACI':
        sp = sorted([T_[k] for k in spam_keys], key=lambda t: t['key'])
        if w == 'RC2':
            out.append((f'■ {SPAM_G} — geliştirme başladı ({len(sp)} iş, RC5\'e kadar)', 'b'))
            out += [(f"• {t['key']} {t['summary'][:36]}", None) for t in sp]
        elif w == 'RC3':
            out.append((f'■ Spam geliştirmeleri ve PR incelemelerinin devamı ({len(sp)} iş · {SA.get("RC3", 0):.1f} g)', 'red'))
        elif w == 'RC5':
            out.append((f'■ Spam geliştirmelerinin test bulgularıyla tamamlanması ({len(sp)} iş · {SA.get("RC5", 0):.1f} g)', 'b'))
    if p == 'Berat DALSUNA':
        sh = sorted([T_[k] for k in sh_keys], key=lambda t: t['key'])
        if w == 'RC3':
            out.append((f'■ {SH_G} — geliştirme (RC3–RC5) · {SHA.get("RC3", 0):.1f} g', 'b'))
            if SHT: out.append((f"İş gücü: mevcut {SHT['rem']:.1f} g → Aralık planı {SHT['plan']:.1f} g · düşen {SHT['drop']:.1f} g", 'red'))
            out += [(f"• {t['key']} {t['summary'][:30]} · {SHI.get(t['key'], {}).get('plan', 0):.1f} / {(t['remaining'] or 0):.1f} g", None) for t in sh]
        elif w in ('RC4', 'RC5'):
            out.append((f'■ Shared mailbox — geliştirme devam ({len(sh)} iş · {SHA.get(w, 0):.1f} g)', 'b'))
        elif w == 'RC6':
            out.append((f'■ Shared mailbox — test ve eksiklerin kapatılması ({len(sh)} iş · {SHA.get(w, 0):.1f} g)', 'b'))
            if SHT: out.append((f"Aralık toplamı {SHT['plan']:.1f} g / mevcut {SHT['rem']:.1f} g", 'red'))
    items_ = by_person[p][w]
    groups_ = defaultdict(list)
    for sym, t in items_: groups_[t['group'] or ''].append((sym, t))
    for g in sorted(groups_, key=lambda g: (g == '', g)):
        lst = sorted(groups_[g], key=lambda x: ('✓•→↪'.index(x[0]), x[1]['key']))
        open_ = [x for x in lst if x[0] != '✓']; done_ = [x for x in lst if x[0] == '✓']
        if g:
            gw = sorted(gweeks.get((p, g), []), key=WI.get)
            multi = len(gw) > 1 and len(gcount[(p, g)]) >= 2
            if open_ and multi and w != gw[0]:
                phase = 'tamamlanma' if w == gw[-1] else 'devam'
                out.append((f'■ {g} — {phase} ({len(open_)} iş)', 'b'))
            elif open_:
                out.append((f'■ {g}', 'b')); out += [(t_line(*x), None) for x in open_]
            if done_:
                if not open_: out.append((f'■ {g}', 'b'))
                out += [(t_line(*x), 'gray') for x in done_]
        else:
            out += [(t_line(*x), 'gray' if x[0] == '✓' else None) for x in lst]
    tl = tests_by.get((p, w), [])
    if tl:
        out.append((f"▶ {tl[0]['rc']} sürüm testleri: {len(tl)} iş · {sum(x['eff'] for x in tl):.1f} g", 'b'))
        out.append(('   ' + ', '.join(x['key'].replace('MPS-', '') for x in tl), None))
    for a_ in acts_by.get((p, w), []):
        out.append((f"◆ {a_['text']} · {a_['d']:.1f} g (%{100*a_['pct']:.0f})", 'act'))
    return out, ld, capx
BASE_CAP = {x[0]: x[3] for x in res}
T_ = {t['key']: t for t in tasks}
STY = {None: InlineFont(rFont=FONT, sz=8), 'b': InlineFont(rFont=FONT, sz=8, b=True), 'red': InlineFont(rFont=FONT, sz=8, b=True, color='C00000'),
       'gray': InlineFont(rFont=FONT, sz=8, color='808080'), 'act': InlineFont(rFont=FONT, sz=8, b=True, color='375623')}
for team in TEAMS:
    people = [p for p in res if p[1] == team and (by_person.get(p[0]) or any(k[0] == p[0] for k in tests_by) or any(k[0] == p[0] for k in acts_by)
                                                  or p[0] in ('İlker BALTACI', 'Berat DALSUNA'))]
    if not people: continue
    ws.cell(r, 1, TEAM_LABEL[team]).font = F(bold=True)
    for col in range(1, 3 + len(WK)): ws.cell(r, col).fill = fill(COL[team][1])
    r += 1
    for p in people:
        name, _, role, capw, _ = p
        ws.cell(r, 1, team).font = F(); ws.cell(r, 1).alignment = Alignment(vertical='top')
        ws.cell(r, 2, f'{name}\n{role}').font = F(bold=True); ws.cell(r, 2).alignment = Alignment(wrap_text=True, vertical='top')
        maxl = 2
        for i, w in enumerate(WK):
            lines, ld, capx = cell_lines(name, w)
            c = ws.cell(r, 3 + i)
            if lines:
                rt = CellRichText()
                for k_, (tx, st) in enumerate(lines):
                    rt.append(TextBlock(STY[st], tx + ('\n' if k_ < len(lines) - 1 else '')))
                c.value = rt
            c.alignment = Alignment(wrap_text=True, vertical='top')
            if WI[w] < WI['RC3']:
                c.fill = fill('F2F2F2')
            elif AV.get((name, w), 1) == 0:
                c.fill = fill('FFC7CE')
            elif ld and capx:
                ratio = ld / capx
                c.fill = fill('FFC7CE' if ratio > 1.5 else 'FCE4D6' if ratio > 1.0001 else 'FFF2CC' if ratio >= 0.95 else 'E2EFDA')
            maxl = max(maxl, sum(1 + len(tx) // 62 for tx, _ in lines))
        ws.row_dimensions[r].height = min(409, 11 * maxl + 3)
        for col in range(1, 3 + len(WK)): ws.cell(r, col).border = Border(bottom=Side(style='thin', color='BFBFBF'), right=Side(style='thin', color='D9D9D9'))
        r += 1
r += 1
ws.cell(r, 2, 'Takvim dışı').font = F(bold=True)
ws.cell(r, 3, 'RC1 test bulguları (RC bekliyor): ' + ', '.join(t['key'] for t in tasks if t['rc'] == 'RC1 bulgusu')).font = F(size=8)
ws.cell(r + 1, 3, 'Backlog: ' + ', '.join(t['key'] for t in tasks if t['rc'] == 'Backlog')).font = F(size=8, color='C00000')
ws.sheet_view.zoomScale = 90

# ================= Özet =================
ws = ws_sum
ws['A1'] = 'GİB · Aralık planı (RC1–RC6) — revize 30.11.2026'; ws['A1'].font = F(bold=True, size=14, color='1F3864')
ws['A2'] = ('Kaynak: Ek1 Jira GİB Aralık, Ek2 Jira test seti, Ek3 EMS Board (30.11), Ek4 PlanAsistan planı (şablon) · '
            'Bu hafta: RC3 geliştirme + RC2 testi (Destek) · RC yayını Cuma–Pazar, testi sonraki Pazartesi kurulumla · hedef 31 Ara')
ws['A2'].font = F(italic=True, color='595959')
r = 4
ws.cell(r, 1, 'PoC skoru (ayrıntı: İlerleme, PoC kalemleri)').font = F(bold=True, size=11); r += 1
for lab_, f_, nf in [('Güncel PoC skoru (30.11.2026)', '=İlerleme!C5', '0.0%'), ('Aralık sonu hedefi', '=İlerleme!C3', '0.0%'),
                     ('Hedefe kalan', '=İlerleme!C6', '+0.0%;-0.0%;0.0%'), ('Başlangıç (PoC raporu)', '=İlerleme!C7', '0.0%'),
                     ('Genel ilerleme bugün (efor)', '=İlerleme!E26', '0.0%'), ('Genel ilerleme bugün (iş)', '=İlerleme!D26', '0.0%')]:
    ws.cell(r, 1, lab_).font = F(bold=True)
    c = ws.cell(r, 2, f_); c.number_format = nf; c.font = F(bold=True, size=11 if 'Güncel' in lab_ else 9)
    r += 1
r += 1
ws.cell(r, 1, 'İş sayısı (bitiş RC\'sine göre)').font = F(bold=True, size=11); r += 1
cols = ['Takım', 'RC1', 'RC2', 'RC3', 'RC4', 'RC5', 'RC6', 'RC1 bulgusu', 'Havuz', 'Backlog', 'Toplam']
NCo = len(cols); LC = CL(NCo - 1)
for i, h in enumerate(cols, 1):
    c = ws.cell(r, i, h); c.font = HDR_FONT; c.fill = fill('C00000') if h == 'RC3' else HDR_FILL; c.alignment = Alignment(horizontal='center')
r += 1; a = r
for team in TEAMS:
    ws.cell(r, 1, TEAM_LABEL[team]).font = F(bold=True)
    for j, w in enumerate(cols[1:-1], 2):
        ws.cell(r, j, f'=COUNTIFS(Görevler!$D$2:$D${TN},"{team}",Görevler!$H$2:$H${TN},"{w}")').font = F()
    ws.cell(r, NCo, f'=SUM(B{r}:{LC}{r})').font = F(bold=True)
    r += 1
ws.cell(r, 1, 'Toplam').font = F(bold=True)
for j in range(2, NCo + 1): ws.cell(r, j, f'=SUM({CL(j)}{a}:{CL(j)}{r-1})').font = F(bold=True)
r += 2
ws.cell(r, 1, 'Kalan efor (gün, açık işler)').font = F(bold=True, size=11); r += 1
for i, h in enumerate(cols, 1):
    c = ws.cell(r, i, h); c.font = HDR_FONT; c.fill = fill('C00000') if h == 'RC3' else HDR_FILL; c.alignment = Alignment(horizontal='center')
r += 1; a = r
for team in TEAMS:
    ws.cell(r, 1, TEAM_LABEL[team]).font = F(bold=True)
    for j, w in enumerate(cols[1:-1], 2):
        c = ws.cell(r, j, f'=SUMIFS(Görevler!$M$2:$M${TN},Görevler!$D$2:$D${TN},"{team}",Görevler!$H$2:$H${TN},"{w}")')
        c.font = F(); c.number_format = '0.0;-0.0;-'
    ws.cell(r, NCo, f'=SUM(B{r}:{LC}{r})').number_format = '0.0;-0.0;-'; ws.cell(r, NCo).font = F(bold=True)
    r += 1
ws.cell(r, 1, 'Toplam').font = F(bold=True)
for j in range(2, NCo + 1):
    c = ws.cell(r, j, f'=SUM({CL(j)}{a}:{CL(j)}{r-1})'); c.font = F(bold=True); c.number_format = '0.0;-0.0;-'
r += 2
ws.cell(r, 1, 'Takım doluluğu (yük / kapasite · geliştirme + test)').font = F(bold=True, size=11); r += 1
dcols = ['Takım', 'RC3 · bu hafta', 'RC4', 'RC5', 'RC6', 'Final test']
for i, h in enumerate(dcols, 1):
    c = ws.cell(r, i, h); c.font = HDR_FONT; c.fill = HDR_FILL; c.alignment = Alignment(horizontal='center')
r += 1; a = r
for team in TEAMS:
    ws.cell(r, 1, TEAM_LABEL[team]).font = F(bold=True)
    for j, w in enumerate(LW, 2):
        wr = 2 + WEEKS.index(w)
        c = ws.cell(r, j, f'=IFERROR(SUMIFS(Yük!$F$2:$F${YN},Yük!$B$2:$B${YN},"{team}",Yük!$C$2:$C${YN},"{w}")/'
                          f'(SUMPRODUCT((Kaynaklar!$B$2:$B${RES_N}="{team}")*Kaynaklar!$D$2:$D${RES_N}*Kaynaklar!${WCOL[w]}$2:${WCOL[w]}${RES_N})*\'RC takvimi\'!$I${wr}),0)')
        c.number_format = '0%'; c.font = F()
    r += 1
rg = f'B{a}:F{r-1}'
ws.conditional_formatting.add(rg, FormulaRule(formula=[f'B{a}>1.5'], fill=fill('FF7C80'), stopIfTrue=True))
ws.conditional_formatting.add(rg, FormulaRule(formula=[f'B{a}>1'], fill=fill('F8CBAD'), stopIfTrue=True))
ws.conditional_formatting.add(rg, FormulaRule(formula=[f'B{a}>=0.95'], fill=fill('FFEB9C'), stopIfTrue=True))
ws.conditional_formatting.add(rg, FormulaRule(formula=[f'B{a}>0'], fill=fill('C6EFCE'), stopIfTrue=True))
r += 1
ws.cell(r, 1, 'RC takvimi').font = F(bold=True, size=11); r += 1
for i, h in enumerate(['RC', 'Geliştirme', 'Yayın (◆ Cuma–Pazar)', 'Test (Destek, Pazartesi kurulum)'], 1):
    c = ws.cell(r, i, h); c.font = HDR_FONT; c.fill = HDR_FILL
r += 1
for w in WEEKS[:-1]:
    a_, b_ = rel(w); nm = MON[w] + dt.timedelta(days=7)
    vals = [w, f"{tr(MON[w])}–{tr(MON[w]+dt.timedelta(days=4))}", f'{tr(a_)}–{tr(b_)}', f'{tr(nm)}–{tr(nm+dt.timedelta(days=4))}']
    for j, v in enumerate(vals, 1):
        c = ws.cell(r, j, v); c.font = F(bold=(w in ('RC2', 'RC3')))
        if w == 'RC3' and j in (1, 2): c.fill = fill('FCE4D6')
        if w == 'RC2' and j in (1, 4): c.fill = fill('FCE4D6')
    r += 1
ws.cell(r, 1, 'Final'); ws.cell(r, 2, '—'); ws.cell(r, 3, 'Hedef 31 Ara'); ws.cell(r, 4, '28 Ara–1 Oca (final test ve bulgu)')
for j in range(1, 5): ws.cell(r, j).font = F()
r += 2
# highlights (static)
ws.cell(r, 1, 'Öne çıkanlar (hazırlık anı)').font = F(bold=True, size=11); r += 1
over = [(p, w, v) for (p, w), v in L.items() if v > cap.get(p, 5) * (0.8 if w == 'TEST' else 1) * AV.get((p, w), 1) * 1.5]
rc2_open = [t for t in tasks if t['rc'] == 'RC2' and not t['done']]
no_est = [t for t in tasks if any(a == 'Tahmin yok' for a, b in t['flags'])]
rcdiff = [t for t in tasks if any(a == 'Jira RC etiketi farklı' for a, b in t['flags'])]
hl = [
    f"• Bu hafta Destek {tcount['RC3']} RC2 işini test ediyor ({teff['RC3']:.1f} g); {len(rc2_open)} tanesi RC2'de bitmedi, testte doğrulanacak.",
    f"• RC3'e alınan RC2 test bulguları (4 saat kuralı): {', '.join(m['rc2bugs'])}.",
    "• Grup başlangıcı öne çekildi: " + '; '.join(f"{g} → {p['start']} ({p['n']} iş {', '.join(p['clusters'])} sonunda)" for g, p in pulled.items()) + '.',
    f"• En yüksek yükün (%150) üstünde {len(over)} kişi-hafta var; en kritik: " +
        ', '.join(f'{p} {w} ({v:.1f} g)' for p, w, v in sorted(over, key=lambda x: -x[2])[:4]) + '.',
    f"• EMS'te {len(rcdiff)} işte board RC'si Jira etiketinden farklı; plan board'a göre yapıldı, Jira'nın güncellenmesi gerekiyor (Kontrol).",
    f"• Tahmini olmayan {len(no_est)} açık iş yük hesabına girmedi (Kontrol).",
    (f"• Shared mailbox iş gücü: mevcut {SHT['rem']:.1f} g → Aralık planı {SHT['plan']:.1f} g; {SHT['drop']:.1f} g düşürüldü (MPS-6686 30 g → 20 g); Berat kapasite üstünde. Ayrıntı: Kapsam C." if SHT else ''),
]
for s in hl:
    c = ws.cell(r, 1, s); c.font = F(size=10); r += 1
r += 1
ws.cell(r, 1, 'Kurallar ve varsayımlar').font = F(bold=True, size=11); r += 1
rules_txt = [
    'EMS işlerinde RC, sorumlu, durum ve ilerleme %: EMS Board (Ek3) esas. Efor: Jira tahmini > Ek4 planı > board tahmini (Birkaç saat 0,5 · 1 gün 1 · 2-3 gün 2,5 · 1 hafta 5 · 2 hafta 10).',
    'Diğer takımlar: RC = Jira RC etiketi; etiket yoksa Ek4 planındaki RC; tamamlanmış etiketsiz işler çözülme haftasına göre RC1/RC2.',
    'Takım = Jira bileşeni (öncelik EMS > İstemci > Destek > DSS); board\'daki her iş EMS.',
    'RC2 testinden gelip RC3\'e alınan hatalar 4 saat (0,5 g) olarak planlandı.',
    'RC2\'de bitmeyen işler RC2 testine dahil edildi; kalan efor bu haftanın yüküne yazıldı.',
    'Board etiket grubunda aynı RC\'de 3\'ten fazla iş bitiyorsa grubun başlangıcı öne çekildi (çoğunluğu başladıysa RC2, yoksa bu hafta) ve kalan efor haftalara yayıldı.',
    'Haftalık kapasiteyi aşan tek iş (ör. 30 g), bitiş RC\'sinden geriye doğru en erken bu haftaya kadar yayıldı.',
    'Test: her RC\'nin işleri bir sonraki hafta Destek tarafından test edilir (iş 0,5 g, hata 0,25 g); araştırma, Destek ve DSS işleri hariç.',
    'Ek4 sadece şablon olarak kullanıldı: güncel Jira Aralık dışa aktarımında olmayan 18 iş plandan çıkarıldı (Kontrol).',
    'PoC skoru: GİB PoC Bulgu Takip dosyasındaki yöntem (Test Kalemleri) = Σ(ağırlık × puan) / Σ değerlendirilen ağırlık; Karşılandı 1 · Kısmen 0,5 · Karşılanmadı 0; Test edilemedi / Üreticiye sorulacak / Değerlendirme dışı paydaya girmez.',
    'Güncel PoC skoru: bulgu dosyasındaki durumlar kullanılmadı; test kalemi → Jira eşlemesi ve ağırlıklar alındı. Bağlı Jira işi kapatıldıysa %100, testteyse %50, geliştirmedeyse (bu haftanın RC3 işleri dahil) %25; puan = MAX(PoC puanı, karşılanma).',
    'Planda olmayan 6 hedef kapsam maddesi (6571, 6662, 6663, 6750, 6780, 6788) müşteri ile mutabık kalınarak kapatıldı; plana RC3\'te kapatılmış olarak eklendi ve PoC\'de karşılandı sayıldı.',
    '%87,2 hedef planı: kullanıcının verdiği 128 iş; listede olmayan plan işleri "ek kapsam" (Kapsam sayfası). RC1 testi bulguları (6) ayrı grupta, düzeltme RC\'si bekleniyor; 6623, 6665, 6723, 6786 backlog\'a alındı.',
    'Genel ilerleme: Aralık kapsamındaki (RC1–RC6) işlerin kümülatif oranı; iş sayısı ve efor (gün) bazında.',
    'Görevler, Yük, Kaynaklar ve RC takvimi sayfaları PM Asistanı / Supabase aktarımı için düz tablo formatında.',
]
for s in rules_txt:
    c = ws.cell(r, 1, '• ' + s); c.font = F(); r += 1
ws.column_dimensions['A'].width = 26
for c in 'BCDEFGHIJK': ws.column_dimensions[c].width = 13

wb.save(OUT)
print('saved', OUT, 'plan rows', PLAN_END, 'control items', len(items))
