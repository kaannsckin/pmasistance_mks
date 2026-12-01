"""Phase-based capacity adjustments on top of model.json -> model2.json"""
import json, sys
from collections import defaultdict

m = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
tasks = m['tasks']; T = {t['key']: t for t in tasks}
WEEKS = ['RC1', 'RC2', 'RC3', 'RC4', 'RC5', 'RC6', 'TEST']
FUT = ['RC3', 'RC4', 'RC5', 'RC6', 'TEST']
FACTOR = {'TEST': 0.8}

# --- capacities / availability
CAP_OVR = {'Fatma AKARSU': (3.0, 'Test (%60 kapasite)'), 'Ahmet Numan ŞEKER': (3.75, 'Test (%75 kapasite)'),
           'Sakine Ayça ALPARSLAN': (4.0, 'Test (%80 kapasite)'),
           'Vedat GÖKOĞLU': (5, 'Test desteği / Destek ekibi koordinasyonu'),
           'Osman ÇÖREKCİ': (5, 'Geliştirme desteği, PR kontrolü, ekip koordinasyonu')}
res = []
for r in m['resources']:
    r = list(r)
    if r[0] in CAP_OVR: r[3], r[2] = CAP_OVR[r[0]]
    res.append(r)
m['resources'] = res
BASE = {r[0]: r[3] for r in res}
HOME = {r[0]: r[1] for r in res}
AVAIL = {('İlker BALTACI', 'RC4'): 0.0}
m['avail'] = [[p, w, v] for (p, w), v in AVAIL.items()]
def cap(p, w): return BASE.get(p, 5) * FACTOR.get(w, 1) * AVAIL.get((p, w), 1)

load = [dict(p=p, team=tm, w=w, kind=k, key=key, d=d) for p, tm, w, k, key, d in m['load']]
notes = []

# --- 1) Spam (İlker BALTACI): RC3 dev + PR, RC4 izin, RC5 completion with test findings
SPAM = 'Spam ve zararlı yazılım'
spam_keys = {t['key'] for t in tasks if t['group'] == SPAM and t['assignee'] == 'İlker BALTACI'
             and t['rc'] in ('RC2', 'RC3', 'RC4', 'RC5') and not t['done']}
spam_rem = sum(T[k]['remaining'] or 0 for k in spam_keys)
load = [x for x in load if not (x['key'] in spam_keys and x['kind'] == 'Geliştirme')]
SPAM_ALLOC = {'RC3': 5.0, 'RC5': 2.0}
for w, d in SPAM_ALLOC.items():
    load.append(dict(p='İlker BALTACI', team='EMS', w=w, kind='Geliştirme', key='GRUP: Spam', d=d))
for k in spam_keys:
    T[k]['notes'].append('Spam fazı: RC2 başladı · RC3 geliştirme + PR incelemesi · RC4 izin · RC5 test bulgularıyla tamamlanma')
notes.append(('Spam grubu faz planı', 'İlker BALTACI', f'{len(spam_keys)} iş · kalan tahmin {spam_rem:.1f} g → planlanan RC3 {SPAM_ALLOC["RC3"]} g + RC5 {SPAM_ALLOC["RC5"]} g (RC4 izin). Kalan tahminle fark: {spam_rem - sum(SPAM_ALLOC.values()):.1f} g'))
# 2) İzin: move remaining RC4 dev load of İlker BALTACI to RC5
for x in load:
    if x['p'] == 'İlker BALTACI' and x['w'] == 'RC4': x['w'] = 'RC5'

# --- 3) Shared mailbox (Berat): RC3-RC5 dev, RC6 test & gap closing; sized to capacity
SH = 'Shared mailbox / klasör paylaşımı'
t_ = T['MPS-6686']; t_['effort'] = 20.0; t_['remaining'] = 20.0
t_['notes'].append('Efor 30 g → 20 g düşürüldü (30.11.2026 kararı)'); t_['effort_src'] = 'Kullanıcı kararı (30 g → 20 g)'
sh_keys = {t['key'] for t in tasks if t['group'] == SH and t['assignee'] == 'Berat DALSUNA' and not t['done']}
sh_rem = sum(T[k]['remaining'] or 0 for k in sh_keys)
load = [x for x in load if not (x['key'] in sh_keys and x['kind'] == 'Geliştirme')]
other = defaultdict(float)
for x in load:
    if x['p'] == 'Berat DALSUNA': other[x['w']] += x['d']
# tahminler korunur: %85 geliştirme RC3–RC5 (Berat'ın toplam yükü bu üç haftada eşitlenir), %15 RC6 test ve eksik kapatma
SH_ALLOC = {}
dev_total = round(sh_rem * 0.85, 2)
tgt = (sum(other[w] for w in ('RC3', 'RC4', 'RC5')) + dev_total) / 3
for w in ('RC3', 'RC4', 'RC5'):
    SH_ALLOC[w] = round(max(0.0, tgt - other[w]), 2)
SH_ALLOC['RC6'] = round(sh_rem - sum(SH_ALLOC.values()), 2)
for w, d in SH_ALLOC.items():
    load.append(dict(p='Berat DALSUNA', team='EMS', w=w, kind='Geliştirme' if w != 'RC6' else 'Test / eksik kapatma',
                     key='GRUP: Shared mailbox', d=d))
ORIG = {'MPS-6686': 30.0}
m['shared_items'] = []
for k in sorted(sh_keys):
    r_ = T[k]['remaining'] or 0
    o_ = ORIG.get(k, T[k]['remaining'])
    m['shared_items'].append(dict(key=k, summary=T[k]['summary'], rem=o_, plan=r_, drop=round((o_ or 0) - r_, 2)))
orig_tot = sum((x['rem'] or 0) for x in m['shared_items'])
m['shared_total'] = dict(rem=round(orig_tot, 2), plan=round(sh_rem, 2), drop=round(orig_tot - sh_rem, 2))
for k in sh_keys:
    T[k]['notes'].append('Shared mailbox fazı: RC3–RC5 geliştirme · RC6 test ve eksiklerin kapatılması (kapasiteye göre oranlandı)')
notes.append(('Shared mailbox faz planı', 'Berat DALSUNA', f'{len(sh_keys)} iş · efor {orig_tot:.1f} g → {sh_rem:.1f} g (MPS-6686 30 g → 20 g düşürüldü; diğer tahminler korundu). '
              f'Dağılım: RC3 {SH_ALLOC["RC3"]} · RC4 {SH_ALLOC["RC4"]} · RC5 {SH_ALLOC["RC5"]} geliştirme · RC6 {SH_ALLOC["RC6"]} test/eksik kapatma → Berat kapasite üstünde (over-kontenjan)'))

# --- 4) Tests RC4..TEST weeks: Fatma / Numan / Sakine fill their capacity
TESTERS3 = ['Fatma AKARSU', 'Ahmet Numan ŞEKER', 'Sakine Ayça ALPARSLAN']
load = [x for x in load if not (x['kind'] == 'Test' and x['w'] in ('RC4', 'RC5', 'RC6', 'TEST'))]
dev = defaultdict(float)
for x in load: dev[(x['p'], x['w'])] += x['d']
for w in ['RC4', 'RC5', 'RC6', 'TEST']:
    rows = sorted([x for x in m['tests'] if x['week'] == w], key=lambda x: (x['team'], x['key']))
    cnt = defaultdict(int)
    fillv = {p: max(0.0, cap(p, w) - dev[(p, w)]) for p in TESTERS3}
    for x in rows:
        p = min(TESTERS3, key=lambda p: ((cnt[p] + 1) / max(fillv[p], 0.01), TESTERS3.index(p)))
        cnt[p] += 1; x['tester'] = p
    for p in TESTERS3:
        n = cnt[p]
        for x in rows:
            if x['tester'] == p: x['eff'] = round(fillv[p] / n, 3) if n else 0
        if n and fillv[p] > 0:
            load.append(dict(p=p, team='Destek', w=w, kind='Test', key=f'{n} test kalemi', d=round(fillv[p], 3)))
    for x in rows:
        t = T[x['key']]; t['tester'] = x['tester']; t['test_eff'] = x['eff']

# --- 5) Capacity-fill activities
L = defaultdict(float)
for x in load: L[(x['p'], x['w'])] += x['d']
acts = []
def fill_act(p, weeks, text):
    for w in weeks:
        g = round(cap(p, w) - L[(p, w)], 2)
        if g > 0.05:
            acts.append(dict(p=p, team=HOME[p], w=w, text=text, d=g, pct=g / (BASE[p] * FACTOR.get(w, 1))))
            load.append(dict(p=p, team=HOME[p], w=w, kind='Aktivite', key=text, d=g)); L[(p, w)] += g
fill_act('Osman ÇÖREKCİ', ['RC3', 'RC4', 'RC5', 'RC6'], 'Geliştirme faaliyetlerine destek, PR kontrolü, ekip koordinasyonu')
fill_act('Tulay AVAN', ['RC3', 'RC4', 'RC5', 'RC6'], 'Geliştirme faaliyetlerine destek, PR kontrolü, ekip koordinasyonu')
fill_act('Vedat GÖKOĞLU', ['RC4', 'RC5', 'RC6'], 'Test faaliyetlerine destek ve Destek ekibi koordinasyonu')
for p in ['Kadir KORKMAZ', 'Mücahit YILMAZ', 'İlker DEMİR']:
    fill_act(p, ['RC5', 'RC6'], 'Bug fix ve EMS geliştirmelerinin tamamlanması')
for p in ['Arda YASAN', 'Begüm SÖZEN', 'Salih OKUR', 'Yasin KAYA', 'İlker BALTACI', 'İlker BOZHÜYÜK', 'Berat DALSUNA']:
    fill_act(p, ['RC6'], 'Test bulgularının çözülmesi')

m['load'] = [[x['p'], x['team'], x['w'], x['kind'], x['key'], round(x['d'], 3)] for x in load]
m['activities'] = acts
m['phase_notes'] = notes
m['spam_alloc'] = SPAM_ALLOC; m['shared_alloc'] = SH_ALLOC
json.dump(m, open(OUT, 'w'), ensure_ascii=False, indent=1, default=str)
for p in sorted({x['p'] for x in load}):
    print(f'{p:24}', ' '.join(f"{w}:{L[(p,w)]:5.1f}/{cap(p,w):4.1f}" for w in FUT))
print(notes)
