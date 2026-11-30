import openpyxl,warnings,json,collections,re,pandas as pd,sys
warnings.filterwarnings('ignore')
wv=openpyxl.load_workbook('data2/poc.xlsx',data_only=True)
m=json.load(open('model.json')); T={t['key']:t for t in m['tasks']}
lab={}
for f in ['data/a5be81f6-gib_aral_k_Jira_2026-11-30T18_17_080300.csv','data/67d41789-gib_testset_Jira_2026-11-30T18_17_390300.csv']:
    df=pd.read_csv(f)
    lc=[c for c in df.columns if c.startswith('Labels')]
    for _,r in df.iterrows(): lab[r['Issue key']]=set(str(x) for x in r[lc] if pd.notna(x))
items=[dict(no=r[0],alan=r[1],onem=r[2],w=r[3],adim=str(r[4] or ''),poc=r[6]) for r in wv['Test Kalemleri'].iter_rows(min_row=3,max_row=240,values_only=True) if r[0]]
gl={r[2]:r for r in wv['Genel Liste'].iter_rows(min_row=3,max_row=400,values_only=True) if r[2]}
W=['RC1','RC2','RC3','RC4','RC5','RC6']
P={'Karşılandı':1,'Kısmen karşılandı':0.5,'Karşılanmadı':0}
for i in items:
    g=gl.get(i['no']); i['keys']=re.findall(r'MPS-\d+',str(g[13])) if g else []
    i['title']=g[5] if g else None
    ks=[T[k] for k in i['keys'] if k in T]
    i['labels']=set().union(*[lab.get(k,set()) for k in i['keys']]) if i['keys'] else set()
    if not ks: i['rc']=None; continue
    rcs=[t['rc'] for t in ks]
    bad=[x for x in rcs if x not in W]; i['rc']= bad[0] if bad else max(rcs,key=W.index)
    i['done']=all(t['done'] for t in ks)
def res(i,n):
    if 'değerlendirme_dışı' in i['labels']: return 'Değerlendirme dışı'
    if i['rc'] in W and W.index(i['rc'])<=n: return 'Karşılandı'
    return i['poc']
def score(n):
    s=e=0
    for i in items:
        k=P.get(res(i,n))
        if k is None: continue
        s+=i['w']*k;e+=i['w']
    return s/e,e
print('base',score(-1))
for n,w in enumerate(W): print(w,score(n))
c=collections.Counter((i['rc'],i['poc']) for i in items if i['rc']=='Havuz')
print(c)
hv=[i for i in items if i['rc']=='Havuz' and i['poc'] in ('Karşılanmadı','Kısmen karşılandı','Test edilemedi','Üreticiye sorulacak')]
for i in sorted(hv,key=lambda x:-x['w']): print(i['no'],i['onem'],i['w'],i['poc'],i['keys'],i['title'])
json.dump(items,open('poc_items.json','w'),ensure_ascii=False,default=list)
