import React, { useRef, useState } from 'react';
import { AJAN_PANELI_SEMA_MIN, AJAN_PANELI_SEMA_SURUMU, AJAN_PANELI_SURUMU } from '@/agent-panel/supabase/functions/_shared/core/surum.ts';
import { Card } from '../modern/ui';
import { useTablistKeys } from '../modern/useMenuKeys';

/**
 * Ajan Paneli ekran kabuğu (docs/AJAN_PANELI.md › Ekranlar): bölüm sekmeleri ve boş durumlar. Ayarlar yalnız
 * "Kaynaklar ve ayarlar" bölümündedir; başka bölüm ayar alanı taşımaz. Bölümler veriyle sonraki sürümlerde dolar.
 */

type SectionKey = 'genel' | 'pano' | 'kosular' | 'ajanlar' | 'sinyaller' | 'kararlar' | 'izlenebilirlik' | 'ayarlar';

const SECTIONS: { key: SectionKey; label: string; empty?: { title: string; text: string } }[] = [
    { key: 'genel', label: 'Genel bakış', empty: { title: 'Henüz proje yok', text: 'Kaynaklar ve ayarlar bölümünden bir proje eklendiğinde canlı koşular, bekleyen kararlar, açık sinyaller ve bugünkü maliyet proje kartlarında görünür.' } },
    { key: 'pano', label: 'Pano', empty: { title: 'Pano boş', text: 'Kaynak bağlandığında işler ortak durum sütunlarında görünür; kaynağın kendi durumu küçük bir etiketle yanında kalır.' } },
    { key: 'kosular', label: 'Koşular', empty: { title: 'Henüz koşu yok', text: 'Claude Code ya da Codex telemetrisi bağlandığında canlı ve geçmiş koşular, token ve önbellek kullanımıyla burada listelenir.' } },
    { key: 'ajanlar', label: 'Ajanlar', empty: { title: 'Tanımlı ajan yok', text: 'Ajanlar Kaynaklar ve ayarlar bölümünde tanımlanır; tamamlanan iş başına maliyet, yeniden çalışma oranı ve çevrim süresi burada görünür.' } },
    { key: 'sinyaller', label: 'Sinyaller', empty: { title: 'Açık sinyal yok', text: 'Takılan koşu, bütçe aşımı ya da kopuk iz gibi bir kural tetiklendiğinde sinyal kanıtıyla burada görünür.' } },
    { key: 'kararlar', label: 'Kararlar', empty: { title: 'Bekleyen karar yok', text: 'Ajanların onay ya da girdi beklediği işler en eskisi üstte olacak biçimde burada sıralanır.' } },
    { key: 'izlenebilirlik', label: 'İzlenebilirlik', empty: { title: 'İz zinciri boş', text: 'İş, koşu, commit, PR, CI ve review kayıtları bağlandıkça her halkanın kapsamı ve boşlukları burada görünür.' } },
    { key: 'ayarlar', label: 'Kaynaklar ve ayarlar' },
];

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[15px]">
        <dt className="min-w-[11rem] m-text-3">{label}</dt>
        <dd className="m-0 m-text">{children}</dd>
    </div>
);

const Settings: React.FC<{ email: string; schema: number; actions: React.ReactNode }> = ({ email, schema, actions }) => (
    <div className="flex flex-col gap-4">
        <Card title="Projeler, kaynaklar ve ajanlar" subtitle="Proje profilleri, kaynak bağlantıları, alma anahtarları, ajan tanımları ve saklama süreleri burada yönetilecek.">
            <p className="m-0 text-[15px] m-text-2">Henüz tanımlı bir şey yok.</p>
        </Card>
        <Card title="Sürüm">
            <dl className="m-0 flex flex-col gap-1.5">
                <Row label="Ajan Paneli">{AJAN_PANELI_SURUMU}</Row>
                <Row label="Veritabanı şeması">sunucu {schema} · bu uygulama {AJAN_PANELI_SEMA_SURUMU} (en az {AJAN_PANELI_SEMA_MIN} ister)</Row>
            </dl>
        </Card>
        <Card title="Oturum ve bağlantı" subtitle={email}>{actions}</Card>
    </div>
);

const AgentPanelShell: React.FC<{ email: string; schema: number; actions: React.ReactNode }> = ({ email, schema, actions }) => {
    const [section, setSection] = useState<SectionKey>('genel');
    const tablistRef = useRef<HTMLDivElement>(null);
    useTablistKeys(tablistRef);
    const current = SECTIONS.find(s => s.key === section)!;
    return (
        <div className="flex flex-col gap-4 min-w-0">
            <div ref={tablistRef} role="tablist" aria-label="Ajan Paneli bölümleri" className="m-segmented self-start max-w-full">
                {SECTIONS.map(s => (
                    <button key={s.key} type="button" role="tab" id={`ajan-paneli-sekme-${s.key}`} className="m-segment"
                        aria-selected={section === s.key} aria-controls="ajan-paneli-bolum" onClick={() => setSection(s.key)}>
                        {s.label}
                    </button>
                ))}
            </div>
            <div id="ajan-paneli-bolum" role="tabpanel" aria-labelledby={`ajan-paneli-sekme-${section}`} tabIndex={0} className="min-w-0 rounded-2xl">
                {current.empty ? (
                    <section className="m-surface rounded-2xl p-8 flex flex-col items-center text-center gap-2">
                        <h2 className="m-0 text-[19px] font-semibold m-text">{current.empty.title}</h2>
                        <p className="m-0 max-w-[60ch] text-[15px] m-text-2">{current.empty.text}</p>
                    </section>
                ) : <Settings email={email} schema={schema} actions={actions} />}
            </div>
        </div>
    );
};

export default AgentPanelShell;
