"""Merge Ek1 (Jira GİB Aralık), Ek2 (Jira test seti), Ek3 (EMS Board), Ek4 (önceki plan) into one task model."""
import pandas as pd, openpyxl, re, math, json, datetime as dt, sys

DATA = sys.argv[1]
OUT = sys.argv[2]
D = dt.date
TODAY = D(2026, 11, 30)
WEEKS = ['RC1', 'RC2', 'RC3', 'RC4', 'RC5', 'RC6', 'TEST']
MON = {'RC1': D(2026, 11, 16), 'RC2': D(2026, 11, 23), 'RC3': D(2026, 11, 30), 'RC4': D(2026, 12, 7),
       'RC5': D(2026, 12, 14), 'RC6': D(2026, 12, 21), 'TEST': D(2026, 12, 28)}
CUR = 'RC3'
WI = {w: i for i, w in enumerate(WEEKS)}

def week_of(d):
    if d is None: return None
    for w in reversed(WEEKS):
        if d >= MON[w]: return w
    return 'RC1'

USERS = {
 'vedat.gokoglu': 'Vedat GÖKOĞLU', 'mucahit.yilmaz': 'Mücahit YILMAZ', 'korkmaz.kadir': 'Kadir KORKMAZ',
 'ilker.demir': 'İlker DEMİR', 'yasin.kaya': 'Yasin KAYA', 'murat.seckin': 'Murat SEÇKİN',
 'begum.sozen': 'Begüm SÖZEN', 'tulay.avan': 'Tulay AVAN', 'fatma.akarsu': 'Fatma AKARSU',
 'berat.dalsuna': 'Berat DALSUNA', 'numan.seker': 'Ahmet Numan ŞEKER', 'ayca.alparslan': 'Sakine Ayça ALPARSLAN',
 'arda.yasan': 'Arda YASAN', 'ilker.bozhuyuk': 'İlker BOZHÜYÜK', 'ilker.baltaci': 'İlker BALTACI',
 'salih.okur': 'Salih OKUR', 'umur.kayali': 'Umur KAYALI', 'erdem.nayin': 'Erdem NAYİN', 'hakan.adali': 'Hakan ADALİ',
}
BOARD_USERS = {'Salih': 'Salih OKUR', 'Umur Kayalı': 'Umur KAYALI', 'İlker Bo.': 'İlker BOZHÜYÜK',
               'İlker Ba.': 'İlker BALTACI', 'Arda': 'Arda YASAN', 'Yasin': 'Yasin KAYA', 'Berat': 'Berat DALSUNA',
               'Begüm': 'Begüm SÖZEN', 'Osman': 'Osman ÇÖREKCİ'}
EK4_NAMES = {'mkss s': 'Murat SEÇKİN'}
RESOURCES = [  # name, team, role, weekly capacity (g), jira user
 ('Arda YASAN', 'EMS', 'Geliştirme', 5, 'arda.yasan'), ('Begüm SÖZEN', 'EMS', 'Geliştirme', 5, 'begum.sozen'),
 ('Berat DALSUNA', 'EMS', 'Geliştirme', 5, 'berat.dalsuna'), ('Salih OKUR', 'EMS', 'Geliştirme', 5, 'salih.okur'),
 ('Yasin KAYA', 'EMS', 'Geliştirme', 5, 'yasin.kaya'), ('İlker BALTACI', 'EMS', 'Geliştirme', 5, 'ilker.baltaci'),
 ('İlker BOZHÜYÜK', 'EMS', 'Geliştirme (yarı zamanlı)', 2.5, 'ilker.bozhuyuk'),
 ('Osman ÇÖREKCİ', 'EMS', 'Kod inceleme / bulgu sorumlusu', 5, ''),
 ('Murat SEÇKİN', 'EMS', 'Proje yöneticisi', 5, 'murat.seckin'),
 ('Kadir KORKMAZ', 'İstemci', 'Geliştirme', 5, 'korkmaz.kadir'),
 ('Mücahit YILMAZ', 'İstemci', 'Geliştirme (yarı zamanlı)', 2.5, 'mucahit.yilmaz'),
 ('Tulay AVAN', 'İstemci', 'Geliştirme', 5, 'tulay.avan'), ('İlker DEMİR', 'İstemci', 'Geliştirme', 5, 'ilker.demir'),
 ('Ahmet Numan ŞEKER', 'Destek', 'Test', 5, 'numan.seker'), ('Fatma AKARSU', 'Destek', 'Test', 5, 'fatma.akarsu'),
 ('Sakine Ayça ALPARSLAN', 'Destek', 'Test', 5, 'ayca.alparslan'), ('Vedat GÖKOĞLU', 'Destek', 'Test', 5, 'vedat.gokoglu'),
 ('Umur KAYALI', 'Genel', 'Geliştirme / mimari', 5, 'umur.kayali'),
 ('Erdem NAYİN', 'DSS', 'Geliştirme', 5, 'erdem.nayin'), ('Hakan ADALİ', 'DSS', 'Geliştirme', 5, 'hakan.adali'),
]
TESTERS = ['Ahmet Numan ŞEKER', 'Fatma AKARSU', 'Sakine Ayça ALPARSLAN', 'Vedat GÖKOĞLU']
HOME = {r[0]: r[1] for r in RESOURCES}

LABEL_NAMES = {'spam': 'Spam ve zararlı yazılım', 'shared-maılbox': 'Shared mailbox / klasör paylaşımı',
 'spf-dkım-dmarc-arc': 'SPF / DKIM / DMARC / ARC', 'legal-hold': 'Legal hold / saklama', 'arşiv': 'Arşiv ve geri yükleme',
 'kural': 'Posta kuralları', 'auth': 'Kimlik doğrulama', 'rbac': 'RBAC / yetki', 'göç': 'Göç', 'cos': 'COS / politika',
 'smtp': 'SMTP', 'ımap': 'IMAP', 'lısans': 'Lisans / sistem', 'ooo': 'Otomatik yanıt (OOO)', 'arama': 'Arama',
 'evrak-çantası': 'Evrak çantası', 'plugın': 'Eklenti', 'apı': 'API / otomasyon', 'ybs': 'Yönetici uyarıları (YBS)',
 'audıt': 'Denetim kaydı', 'ars': 'Hesap / vekâlet'}
TAHMIN = {'Birkaç saat': 0.5, '1 gün': 1, '2-3 gün': 2.5, '1 hafta': 5, '2 hafta': 10}

def nn(v):
    if v is None: return None
    if isinstance(v, float) and math.isnan(v): return None
    return v

def multi(row, prefix):
    return [str(row[c]).strip() for c in row.index if (c == prefix or c.startswith(prefix + '.')) and nn(row[c]) is not None]

def jdate(s):
    s = nn(s)
    if s is None: return None
    return dt.datetime.strptime(s, '%d/%b/%y %H:%M').date()

# ---------- Ek4 (previous plan) ----------
ek4 = {}
ws = openpyxl.load_workbook(f'{DATA}/0e180b35-GIB-Aralik-plani.xlsx')['Plan']
team = None
for r in ws.iter_rows(min_row=5, values_only=True):
    a = r[0]
    if a is None: continue
    a = str(a)
    for t, name in [('EMS takımı', 'EMS'), ('İstemci takımı', 'İstemci'), ('Destek takımı', 'Destek'),
                    ('DSS takımı', 'DSS'), ('Takımı belirsiz', 'Genel')]:
        if a.startswith(t): team = name
    if re.match(r'^(MPS|DSSSEC)-\d+$', a):
        ek4[a] = dict(summary=r[1], type=r[2], assignee=EK4_NAMES.get(r[3], r[3]), epic=r[4], start=r[5], end=r[6],
                      effort=r[7], rem=r[8], status=r[9], jstatus=r[10], jrc=r[11], team=team)

# ---------- Jira ----------
e1 = pd.read_csv(f'{DATA}/a5be81f6-gib_aral_k_Jira_2026-11-30T18_17_080300.csv')
e2 = pd.read_csv(f'{DATA}/67d41789-gib_testset_Jira_2026-11-30T18_17_390300.csv')
jira = {}
for src, df in [('Ek2', e2), ('Ek1', e1)]:  # Ek1 overwrites Ek2 when in both
    for _, row in df.iterrows():
        k = row['Issue key']
        labels = multi(row, 'Labels')
        rcs = sorted([l.upper() for l in labels if re.fullmatch(r'RC\d', l, re.I)])
        jira[k] = dict(
            summary=row['Summary'], itype=row['Issue Type'], status=row['Status'],
            assignee=USERS.get(row['Assignee'], str(row['Assignee'])), comps=multi(row, 'Component/s'),
            labels=labels, rc=rcs[-1] if rcs else None, oe=nn(row['Original Estimate']),
            re_=nn(row['Remaining Estimate']), spent=nn(row['Time Spent']), created=jdate(row['Created']),
            resolved=jdate(row['Resolved']), updated=jdate(row['Updated']),
            src=('Ek1+Ek2' if (k in jira or (src == 'Ek1' and k in set(e2['Issue key']))) else src))

# ---------- EMS Board ----------
bd = pd.read_excel(f'{DATA}/3c4ec8b2-EMS-Board-Liste-2026-11-30.xlsx', 'Liste')
board = {}
for _, row in bd.iterrows():
    tags = [t.strip() for t in str(nn(row['Etiketler']) or '').split(',') if t.strip()]
    rc = [t.upper() for t in tags if re.fullmatch(r'RC\d', t, re.I)]
    cr = [t.upper() for t in tags if re.fullmatch(r'CR\d', t, re.I)]
    grp = [t for t in tags if not re.fullmatch(r'(RC|CR)\d', t, re.I) and t.upper() not in ('BUG', 'RENAME')]
    st = nn(row['Başlangıç'])
    board[row['Jira']] = dict(summary=row['Başlık'], kind=row['Tür'], status=row['Durum'],
        assignee=BOARD_USERS.get(nn(row['Sorumlu']), nn(row['Sorumlu'])), reviewer=BOARD_USERS.get(nn(row['İnceleyen']), nn(row['İnceleyen'])),
        tahmin=nn(row['Tahmin']), pct=nn(row['İlerleme %']) or 0, rc=rc[0] if rc else None, cr=cr[0] if cr else None,
        group=grp[0] if grp else None, start=dt.date.fromisoformat(str(st)[:10]) if st else None,
        blok=nn(row['Blok nedeni']), pr=nn(row['PR']))

# ---------- merge ----------
JMAP = {'Closed': 'Tamamlandı', 'Resolved': 'Tamamlandı', 'Testing': 'Testte', 'In Progress': 'Devam ediyor',
        'Reopened': 'Yeniden açıldı', 'Open': 'Yapılacak', 'In Review': 'İncelemede'}
REMOVED = [dict(key=k, **{x: ek4[k][x] for x in ('summary','type','team','assignee','end')}) for k in sorted(set(ek4) - set(jira) - set(board) - {'MPS-6623','MPS-6665','MPS-6723','MPS-6786'})]
keys = sorted(set(jira) | set(board) | {'MPS-6623','MPS-6665','MPS-6723','MPS-6786'}, key=lambda k: (k.split('-')[0], int(k.split('-')[1])))
RC2_TEST_BUGS = set()
SCOPE = set(re.findall(r'MPS-\d+', open('/home/claude/scope.txt').read()))
RC1_FINDINGS = {'MPS-6874', 'MPS-6875', 'MPS-6880', 'MPS-6893', 'MPS-6901', 'MPS-6903'}
BACKLOG = {'MPS-6623', 'MPS-6665', 'MPS-6723', 'MPS-6786'}
MUTABIK = {'MPS-6571', 'MPS-6662', 'MPS-6663', 'MPS-6750', 'MPS-6780', 'MPS-6788'}
tasks = []
for k in keys:
    j, b, p = jira.get(k), board.get(k), ek4.get(k)
    t = dict(key=k, notes=[], flags=[])
    t['summary'] = (j or {}).get('summary') or (b or {}).get('summary') or (p or {}).get('summary')
    # type
    if j: t['type'] = {'Bug': 'Hata', 'Change Request': 'CR'}.get(j['itype'], 'İş')
    elif b: t['type'] = 'Hata' if b['kind'] == 'Bug' else 'İş'
    else: t['type'] = p['type']
    if k == 'MPS-6881': t['type'] = 'Üst kayıt'
    # team
    if b: t['team'] = 'EMS'
    elif j and j['comps']:
        c = j['comps']
        t['team'] = 'EMS' if 'EMS' in c else 'İstemci' if 'İstemci' in c else 'Destek' if 'Destek' in c else 'DSS' if 'DSS' in c else 'Genel'
    elif p: t['team'] = p['team']
    else: t['team'] = 'Genel'
    # assignee
    t['assignee'] = (b and b['assignee']) or (j and j['assignee']) or (p and p['assignee'])
    t['reviewer'] = b['reviewer'] if b else None
    t['epic'] = p['epic'] if p else None
    t['jira_rc'] = j['rc'] if j else (p['jrc'] if p and p['jrc'] not in (None, 'Havuz') else None)
    t['board_rc'] = (b['rc'] or b['cr']) if b else None
    t['group'] = LABEL_NAMES.get(b['group'], b['group']) if b and b['group'] else None
    t['jira_status'] = j['status'] if j else (p['jstatus'] if p else None)
    t['board_status'] = b['status'] if b else None
    t['src'] = '+'.join(x for x, v in [((j or {}).get('src', ''), j), ('Ek3', b)] if v) or 'Ek4'
    if b and j and j['assignee'] and b['assignee'] and j['assignee'] != b['assignee']:
        t['flags'].append(('Sorumlu farklı', f"Board: {b['assignee']} · Jira: {j['assignee']}"))
    # status / done
    if b:
        status = b['status']
    elif j:
        status = JMAP.get(j['status'], j['status'])
    else:
        status = p['status']
    t['status'] = status
    done = status == 'Tamamlandı'
    t['done'] = done
    # RC (end week)
    rc = None
    if b:
        rc = b['rc']
        if not rc:
            rc = 'Havuz'
            if b['cr']: t['notes'].append(f"Board etiketi {b['cr']} (RC yok) → havuz")
        if j and j['rc'] and j['rc'] != b['rc']:
            t['flags'].append(('Jira RC etiketi farklı', f"Board: {b['rc'] or b['cr'] or '-'} · Jira: {j['rc']}"))
    elif j and j['rc']:
        rc = j['rc']
    elif p and p['end'] and str(p['end']).startswith('RC'):
        rc = p['end']
    elif done or (j and j['status'] in ('Testing',) ):
        d = (j and (j['resolved'] or j['updated'])) or None
        rc = week_of(d) if d and d < TODAY else 'RC2'
        if rc not in ('RC1', 'RC2'): rc = 'RC2'
    else:
        rc = 'Havuz'
    t['rc'] = rc
    # RC2 test bugs moved to RC3
    if j and j['itype'] == 'Bug' and j['rc'] == 'RC3' and j['created'] and MON['RC2'] <= j['created'] < MON['RC3'] and rc == 'RC3':
        RC2_TEST_BUGS.add(k)
    if j and j['itype'] == 'Bug' and not j['rc'] and not done and j['created'] and MON['RC2'] <= j['created'] and rc == 'Havuz':
        t['flags'].append(('RC2 testinden gelen bulgu RC bekliyor', f"Jira: {j['status']} · oluşturma {j['created']:%d.%m}"))
    # effort
    eff = None; eff_src = None
    if k in RC2_TEST_BUGS and not done:
        eff, eff_src = 0.5, 'Kural: RC2 test bulgusu → 4 saat'
    elif j and j['oe'] and j['oe'] > 0:
        eff, eff_src = round(j['oe'] / 28800, 2), 'Jira tahmini'
    elif p and p['effort']:
        eff, eff_src = float(p['effort']), 'Ek4 planı'
    elif b and b['tahmin'] in TAHMIN:
        eff, eff_src = TAHMIN[b['tahmin']], f"Board tahmini ({b['tahmin']})"
    t['effort'], t['effort_src'] = eff, eff_src
    # pct & remaining
    if done:
        pct, rem = 100, 0.0
    elif b:
        pct = float(b['pct'])
        rem = round(eff * (1 - pct / 100), 2) if eff else None
    else:
        if j and j['spent'] and j['re_'] is not None and (j['spent'] + j['re_']) > 0:
            pct = round(100 * j['spent'] / (j['spent'] + j['re_']))
        elif status == 'Testte': pct = 90
        else: pct = 0
        if k in RC2_TEST_BUGS: rem = 0.5 if status != 'Testte' else 0.05
        elif j and j['re_'] is not None: rem = round(j['re_'] / 28800, 2)
        elif p and p['rem'] is not None: rem = float(p['rem'])
        elif eff: rem = round(eff * (1 - pct / 100), 2)
        else: rem = None
    t['pct'], t['remaining'] = pct, rem
    if not done and rc != 'Havuz' and not eff and t['type'] not in ('Üst kayıt',):
        t['flags'].append(('Tahmin yok', f"{t['team']} · {t['assignee']}"))
    if k in ek4 and not j and not b:
        t['flags'].append(('Güncel kaynaklarda yok', 'Sadece Ek4 planında var; Ek4 değerleriyle taşındı'))
    if b and b['blok']: t['notes'].append(f"Bloklu: {b['blok']}")
    if b and b['start']: t['board_start'] = b['start']
    else: t['board_start'] = None
    if k in RC2_TEST_BUGS: t['notes'].append('RC2 testinden gelen bulgu, RC3\'e alındı (4 saat)')
    if j and 'Araştırma' in (t['summary'] or ''): t['research'] = True
    else: t['research'] = 'Araştırma' in (t['summary'] or '')
    if rc == 'RC2' and not done: t['notes'].append('RC2 bitmedi → RC2 testine dahil, testte doğrulanacak')
    if k == 'MPS-6881': t['rc'] = 'Havuz'; t['notes'].append('GİB test bulguları üst kaydı')
    t['scope'] = k in SCOPE
    t['backlog'] = k in BACKLOG
    t['rc1_finding'] = k in RC1_FINDINGS
    if k in BACKLOG:
        t['rc'] = 'Backlog'; t['flags'] = [f for f in t['flags'] if f[0] != 'Güncel kaynaklarda yok']
        t['notes'].append("Backlog'a alındı (Ek4'te Aralık içinde planlıydı; güncel Jira Aralık filtresinde yok)")
    t['mutabik'] = k in MUTABIK
    if k in MUTABIK:
        t['rc'] = 'RC3'; t['status'] = 'Mutabık – kapatıldı'; t['done'] = True; t['pct'] = 100; t['remaining'] = 0.0
        t['flags'] = [f for f in t['flags'] if f[0] != 'Tahmin yok']
        t['notes'].append('Müşteri ile mutabık kalınarak kapatıldı (30.11.2026) → PoC\'de karşılandı')
    if k in RC1_FINDINGS:
        t['rc'] = 'RC1 bulgusu'; t['flags'] = [f for f in t['flags'] if not f[0].startswith('RC2 testinden')]
        t['notes'].append('RC1 testi bulgusu (23–27 Kas); düzeltme RC\'si atanmadı')
    tasks.append(t)

# ---------- scheduling ----------
# label groups with >3 open tasks ending in same RC -> pull start forward
from collections import defaultdict, Counter
grp_rc = defaultdict(Counter); grp_started = defaultdict(lambda: [0, 0])
for t in tasks:
    if t['team'] == 'EMS' and t['group'] and t['rc'] in WEEKS and not t['done']:
        grp_rc[t['group']][t['rc']] += 1
pulled = {}
for g, cnt in grp_rc.items():
    clusters = [rc for rc, n in cnt.items() if n > 3]
    if not clusters: continue
    members = [t for t in tasks if t['group'] == g and t['rc'] in clusters and not t['done']]
    started = sum(1 for t in members if t['board_start'] and t['board_start'] < MON[CUR])
    start = 'RC2' if started > len(members) / 2 else CUR
    pulled[g] = dict(start=start, clusters=clusters, n=len(members), started=started)
    for t in members:
        if WI[start] < WI[t['rc']]:
            t['start_rc'] = start
            t['notes'].append(f"Grup kuralı: '{g}' etiketinde {t['rc']} sonunda {cnt[t['rc']]} iş biter → başlangıç {start}")

for t in tasks:
    rc = t['rc']
    if rc not in WEEKS:
        t['start_rc'] = None; continue
    if 'start_rc' not in t:
        s = rc
        cap = 2.5 if t['assignee'] in ('Mücahit YILMAZ', 'İlker BOZHÜYÜK') else 5
        if not t['done'] and t['remaining'] and t['remaining'] > cap and WI[rc] > WI[CUR]:
            n = math.ceil(t['remaining'] / cap)
            s = WEEKS[max(WI[CUR], WI[rc] - n + 1)]
            if s != rc: t['notes'].append(f"Efor {t['remaining']} g > haftalık kapasite → başlangıç {s}")
        t['start_rc'] = s
    t['start'] = MON[t['start_rc']]
    t['end'] = MON[rc] + dt.timedelta(days=4)

# ---------- test tasks ----------
TEST_EFF = {'Hata': 0.25, 'İş': 0.5, 'CR': 0.5}
test_rows = []
load = []  # person, team, week, kind, key, days
tester_load = defaultdict(float)
for t in sorted(tasks, key=lambda x: (WI.get(x['rc'], 99), x['team'], x['key'])):
    rc = t['rc']
    t['test_week'] = t['tester'] = None; t['test_eff'] = 0
    if rc not in WEEKS or rc == 'TEST' or t['type'] == 'Üst kayıt': continue
    if t['team'] == 'Destek' or t['team'] == 'DSS' or t['research'] or t.get('mutabik'): continue
    tw = WEEKS[WI[rc] + 1]
    if t['assignee'] in TESTERS and t['team'] != 'EMS':
        tester = t['assignee']
    else:
        tester = min(TESTERS, key=lambda p: (tester_load[(p, tw)], TESTERS.index(p)))
    te = TEST_EFF.get(t['type'], 0.5)
    tester_load[(tester, tw)] += te
    t['test_week'], t['tester'], t['test_eff'] = tw, tester, te
    js = t['jira_status']
    if tw in ('RC2',):
        tstat = 'Tamamlandı (geçmiş)' if js in ('Closed',) else 'Testte' if js == 'Testing' else 'Kapandı/çözüldü'
    elif tw == 'RC3':
        tstat = ('Test geçti' if js == 'Closed' else 'Testte' if js == 'Testing' else
                 'Test bekliyor' if t['done'] else 'Geliştirme sürüyor – testte doğrulanacak')
    else:
        tstat = 'Planlandı'
    test_rows.append(dict(week=tw, rc=rc, key=t['key'], summary=t['summary'], type=t['type'], team=t['team'],
                          dev=t['assignee'], tester=tester, start=MON[tw], end=MON[tw] + dt.timedelta(days=4),
                          eff=te, jstatus=js, bstatus=t['board_status'], tstatus=tstat,
                          note='; '.join(n for n in t['notes'] if 'RC2' in n)))
    if WI[tw] >= WI[CUR]:
        load.append((tester, HOME.get(tester, 'Destek'), tw, 'Test', t['key'], te))

# dev load: remaining effort spread over [max(start,CUR) .. rc]
for t in tasks:
    if t['done'] or t['rc'] not in WEEKS or not t['remaining']: continue
    rc = t['rc']
    if WI[rc] < WI[CUR]:
        wk = [CUR]  # RC2 leftovers must close this week
    else:
        wk = WEEKS[max(WI[CUR], WI[t['start_rc']]): WI[rc] + 1]
    per = t['remaining'] / len(wk)
    for w in wk:
        load.append((t['assignee'], HOME.get(t['assignee'], t['team']), w, 'Geliştirme', t['key'], round(per, 3)))

for t in tasks:
    for d in ('start', 'end', 'board_start'):
        if t.get(d): t[d] = t[d].isoformat()
for r in test_rows:
    r['start'] = r['start'].isoformat(); r['end'] = r['end'].isoformat()
json.dump(dict(removed=REMOVED, tasks=tasks, tests=test_rows, load=load, resources=RESOURCES, pulled=pulled,
               rc2bugs=sorted(RC2_TEST_BUGS)), open(OUT, 'w'), ensure_ascii=False, indent=1, default=str)
print(len(tasks), 'tasks', len(test_rows), 'tests', len(load), 'load rows')
print('pulled', pulled)
print('rc2 bugs', sorted(RC2_TEST_BUGS))
print(Counter((t['team'], t['rc']) for t in tasks))
