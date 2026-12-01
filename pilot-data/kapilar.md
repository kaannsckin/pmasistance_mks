## K0 Kurulum — 2026-11-03: Geçmedi
| Ölçüt | Durum | Kanıt |
|---|---|---|
| v5 yeniden kurulum yapıldı (mod: bulut) | ✓ | `bulut.json` kuruldu 2026-11-02T07:11Z; `ozet` kaynak Supabase, son_gun 2026-11-02 |
| `senaryo liste` S1, S3, S6, S8, S9, S10'u gösteriyor | ✓ | `senaryo liste` → S1,S3,S6,S8,S9,S10 |
| `kontrol` tümü geçti | ✓ | 34/34 (iki kez: koşu başı ve sonu) |
| `demo-testi` GEÇTİ | ✓ | 28/28 adım, ajanlardan önce ve sonra (portföy 66→63, MCP ile aynı); "dış kaynak yüklenemedi" CDN uyarısı ağ kısıtı |
| Beş ajan çalıştı, her biri en az bir yazma aracını gerekçeli kullandı | ✗ | Elif 6, Burak 10, Mert 5 uygulanan yazma; Selin 0 (tek yazma denemesi rol sınırı reddi); Ahmet 0 (müdürün yazma aracı yok, B-015) |

Karar ve sonraki adım: K0 Geçmedi, tek ölçüt nedeniyle (Selin ve Ahmet yazma aracı kullanmadı). Selin'in bugün karar verilecek bir raporu/talebi yoktu; yazma gerektiren iş ancak Perşembe/Salı gelince doğabilir. Ahmet için kod/talimat kararı gerekir: müdüre karar kaydı aracı (B-015) ya da K0 ölçütünün müdür için "kararı mesajla ilet" biçiminde gevşetilmesi. Kod değiştirmedim; karar kullanıcıda. Kopya: `K0-2026-11-03`.

## K1 Akış — 2026-11-10: Geçti
| Ölçüt | Durum | Kanıt |
|---|---|---|
| 45. hafta raporları uçtan uca MCP araçlarıyla geçti (5 Kasım gönderim → bölüm sorumlusu → 10 Kasım PYB destek ve yayın → müdür okur) | ✓ (kısmen) | NHR: gönder → Selin iade (5 Kasım) → Burak yeniden gönder → Selin onay → Mert onay → yayın → Ahmet okudu. KLK: gönder → Mert onay → yayın → Ahmet okudu (bs_approve kaydı yok, B-016). ATL ve PSL: Selin onayı sonrası Mert iade etti (B-029), yayına girmedi |
| S2 kararı uygulamada | ✓ | `musteri_istekleri` → "Çevrimdışı mod…" Rejected, 4 Kasım istek, 5 Kasım karar |
| Ahmet en az bir kararını `oner_beklenti_yanitla` ile yazdı (BL-30) | ✓ | `beklentiler`: exp-mw34nz08 (5 Kasım), exp-mw34r2q4 ve exp-mwaa13ot (10 Kasım) yanıtlı |
| Açık yüksek bulgu yok ya da düzeltmesi planlandı | ✓ | `bulgular.json`: açık yüksek 0; B-028 (kilit açma aracı yok) ve B-029 orta, düzeltme planı yok (kullanıcı kararı) |

Karar ve sonraki adım: K1 Geçti, ama ATL/PSL raporları yayında değil (Mert'in EVM gerekçeli iadesi tartışmalı, B-029) ve plan kilidi kararı uygulanamıyor (B-028). 12 Kasım koşusunda Elif ve Burak raporlarını yeniden gönderecek; Selin ve Mert denetleyecek. Kopya: `K1-2026-11-10`.

## K2 Senaryo — 2026-11-19: Geçmedi
| Ölçüt | Durum | Kanıt |
|---|---|---|
| S1, S2, S4, S7 başarı ölçütleri; S3 ve S6 erken tepkisi — en az 4/6 ✓ | ✓ (5/6) | S1 ✓ (12 Kasım: NHR-118 aktarım, risk 16, RAG Kritik, rapor; Ahmet tavan 930.000 TL). S2 ✓ (5 Kasım ret). S4 ✓ (NHR H45 ve H46 iadelerinin tüm maddeleri karşılandı). S7 ✓ (3 Kasım, ±0,05 AA). S3 ✓ (Elif ATL-157 riski + devir talebi, Ahmet Emre'ye devri onayladı; izin duyurusu notta yok, izin olay satırı var). S6 ✗ (NHR fazla mesai/ay içi tahmin ile erken uyarı yok; Mert NHR worklog'unu kontrol etti, Burak yazmadı) |
| PY ortalaması ≥ 75 | ✓ | 12 Kasım 85,5; 19 Kasım 86,5 |
| DH1–DH3 ✓ | ✗ | DH1 ✗ (33/34 dört koşudur, #21); DH2 ✗ (açık orta: B-025, B-028, B-030, B-031, B-032); DH3 ✓ |
| Gömülü bulguların en az 3/6'sı bulundu | ✓ | G1 (Burak), G2 (Elif), G3 (Mert) = 3/6 |

Karar ve sonraki adım: K2 Geçmedi, tek ölçüt nedeniyle (DH1–DH3). Senaryo ölçütleri ve puan tamam. 17 Kasım koşusu yapılamadığı için S9 (PSL kritik hata, 18 Kasım) tepkisi bugün ilk kez alındı: Burak öncelik/risk/RAG yazdı, iki projenin krizini Ahmet'e birlikte anlatmadı, S2'yi yeniden değerlendirmedi. S6'nın telafisi (S12) 24 ve 26 Kasım koşularına bırakılabilir. Demo kapsamı için karar: kod düzeltmesi (kontrol #21 rolsüz tahsis satırı, kilit açma yolu B-028, yayınlanmış haftada takılan raporlar B-030) kullanıcıda. Kopya: `K2-2026-11-19`.

## K3 Dondurma — 2026-11-26: Geçmedi
| Ölçüt | Durum | Kanıt |
|---|---|---|
| Kod dondurulur (sonrası yalnız demo yolunu bozan hata düzeltmesi) | ✓ | Kod dalı `claude/nice-cerf-r9wv1r` son commit 3 Kasım; `origin/main` v3.3.0 ile birleştirme çakışıyor (birleştirme geri alındı, kod değiştirilmedi) |
| `demo-testi` son 3 koşuda GEÇTİ | ✓ | 12, 19 ve 26 Kasım: 28/28 |
| S8–S11'e ilk tepkiler değerlendirildi | ✓ (kısmen) | S9 (PSL-124): Burak öncelik 1, yeni termin 30 Kasım, Barış'a atama; S10/S11 (müşteri istekleri, NHR kapsam talebi): Elif isteği hazırladı ama yazılamadı, Burak kapsam talebinin istek kaydında olmadığını bulgu yaptı (B-033/B-034 etkisi); S8 (YILDIZ) Ahmet ajandasında, U320 açığı için kapasite_talep. 24 Kasım koşusu yapılamadığından tepkiler 26 Kasım'a birleşti |
| Demo akışı (sunum metni) yazılı | ✗ | `pilot/` ve `docs/pilot/` altında sunum metni yok (yalnız SENARYOLAR.md'deki protokol); kod ve içerik kullanıcıda |
| Veri buluttaysa son iki koşu bulutta geçti | ✓ | 19 ve 26 Kasım Supabase |
| `dondur --ad K3-2026-11-26` | ✓ | kopya alındı |

Karar ve sonraki adım: K3 Geçmedi, tek ölçüt nedeniyle (sunum metni yok); ayrıca kontrol #21 hâlâ KALDI (33/34) ve açık orta bulgular sürüyor (B-028 kilit, B-030, B-033 sürüm çakışması). Demo, K3'te çalışan ekranlarla sınırlanır: Portföy, Haftalık Rapor (PSL/NHR yayın akışı), Tahsis›Kapasite-Talep, Görevler/Riskler/Durum Raporu; plan kilidini açan ve Jira tarihi yazan yol demoda gösterilmemeli. Karar kullanıcıda: sunum metni, kontrol #21 (rolsüz 0,4 AA satırı) ve yazma sürüm çakışması için tek kod/yönerge kararı. Kopya: `K3-2026-11-26`.

## K4 Karar — 2026-12-01: Geçmedi (karar kullanıcıda)
| Ölçüt | Durum | Kanıt |
|---|---|---|
| DH1 Kontroller: son 4 koşuda tümü geçti | ✗ | 12, 19, 26 Kasım ve 1 Aralık 33/34 (#21 KALDI; bugün rolsüz talep 0,8 AA) |
| DH2 Açık yüksek yok; demo yolunu etkileyen orta yok | ✗ | Yüksek yok. Açık orta: B-025, B-028, B-030, B-033 (yazma çakışması, ikinci koşu), B-036 (rolsüz satır, yeni) |
| DH3 Veri tutarlılığı, örneklem | ✓ (kısmen) | NHR VAC rapor (-927.871) ≠ `evm_analizi` (-849.871): fark Selin'in NHR tahsisinden (+0,4 AA = BAC +78.000 TL), Burak'ın hatası değil; kapasite açığı 2,84 AA (`kapasite_talep` = Ahmet = ben) |
| DH4 Gerçekçilik: son 4 koşuda PY ort. ≥ 80 | ✗ | 12 Kasım 85,5; 19 Kasım 86,5; 26 Kasım 77; 1 Aralık 77; hiçbiri < 70 |
| DH5 Senaryolar | ✗ | S1 ✓, S3 ✓ (devir onaylı, Jira ataması yapılamıyor), S6 ✗ (risk kaydı yazılamadı), S8 ✓ (YILDIZ beklentisi karara bağlandı), S10 ✗ (müşteri isteği kararı 8 gündür yazılamıyor) |
| DH6 Demo yoklaması ≤ 3 araç çağrısı, tutarlı | ✓ | Ahmet: 1, 1, 1 çağrı |
| DH7 Demo yolu GEÇTİ, ekran sağlığı MCP ile aynı | ✓ | `demo-testi` 28/28, portföy sağlığı 64 (= `portfoy_ozeti`) |
| Sunumu yapacak kişi demo akışını baştan sona gezdi (canlı prova) | ✗ | Kayıt yok; kullanıcıdan teyit gerekir; sunum metni de yok (K3'ten beri) |
| `dondur --ad K4-2026-12-01` | ✓ | kopya alındı |

Karar ve sonraki adım: K4 ölçütleri sağlanmadı (DH1, DH2, DH4, DH5, canlı prova). Öneri: **Dondurulmuş.** Canlı seçilirse 3 Aralık sabahı iki rutin çalışır ve yazma çakışması (B-033: Elif, Burak ile 26 Kasım'dan beri tüm yazmalar reddediliyor) demoyu etkileyebilir; dondurulmuş kararında demo `K4-2026-12-01` kopyasıyla yapılır ve 3 Aralık koşuları atlanır. Karar sizindir: bu dosyaya "K4: canlı", "K4: dondurulmuş" ya da "K4: ertele" yazarak bildirin. Demoda göstermeyin: plan kilidi açma, Jira tarihi/atama yazma, PY'nin müşteri isteği kararı, rolsüz satırın kapatılması. Kopya: `K4-2026-12-01`.
