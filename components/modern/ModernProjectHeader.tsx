import React, { useRef, useState } from 'react';
import { Project, ProjectSectionKey, ProjectStatus, RagStatus, View } from '../../types';
import { Icon, IconName } from './icons';
import { SelectionStrip } from './ui';
import { useMenuKeys } from './useMenuKeys';

/**
 * Proje ekranlarının üst kısmı: geri (Portföy), başlık, durum, eylemler ve
 * tek satırlık görünüm seçici. Az kullanılanlar "Diğer" menüsündedir.
 */

export const RAG_TONE: Record<RagStatus, { label: string; tone: string }> = {
    green: { label: 'Yolunda', tone: 'm-tone-ok' },
    amber: { label: 'Riskli', tone: 'm-tone-warn' },
    red: { label: 'Kritik', tone: 'm-tone-bad' },
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
    devam: 'Devam ediyor',
    teklif: 'Teklif aşaması',
    beklemede: 'Beklemede',
    tamamlandi: 'Tamamlandı',
};

interface Tab { view: View; label: string; section: ProjectSectionKey }
interface MoreItem { key: string; label: string; icon: IconName; view?: View; run?: () => void; section?: ProjectSectionKey }

interface ModernProjectHeaderProps {
    project: Project;
    ownerName?: string;
    currentView: View;
    onNavigate: (view: View) => void;
    /** Kullanıcı bu projeye yazamıyor: başlıkta "Salt okunur" etiketi görünür (UI-AKS-23) */
    readOnly?: boolean;
    onBack: () => void;
    exec: boolean;
    aiEnabled: boolean;
    onStatusReport: () => void;
    /** Pazartesi check-up'ı (geçen haftanın RC planı, Jira'dan) */
    onWeeklyCheckup?: () => void;
    /** Yoksa (projeyi düzenleme yetkisi yok) "Yeni görev" düğmesi gösterilmez */
    onNewTask?: () => void;
    onOpenWorkPackages: () => void;
    /** Kural setleri (otomasyon) */
    onOpenAutomation?: () => void;
    /** Rapor otomasyonu (zamanlanmış rapor) */
    onOpenReports?: () => void;
    /** Proje ayarları (sürüm, bileşen, rol, ilerleme, Jira) */
    onOpenSettings?: () => void;
    /** Rolün görebildiği sekmeler (admin görünüm ayarı); yoksa hepsi */
    sections?: ReadonlySet<ProjectSectionKey>;
}

const TABS: Tab[] = [
    { view: View.Dashboard, label: 'Dashboard', section: 'dashboard' },
    { view: View.Overview, label: 'Genel bakış', section: 'overview' },
    { view: View.Roadmap, label: 'Pano', section: 'board' },
    { view: View.Tasks, label: 'Liste', section: 'list' },
    { view: View.Kanban, label: 'Zaman çizelgesi', section: 'timeline' },
    { view: View.Planning, label: 'Planlama', section: 'planning' },
    { view: View.Whiteboard, label: 'Whiteboard', section: 'whiteboard' },
    { view: View.Tests, label: 'Testler', section: 'tests' },
    { view: View.Risks, label: 'Riskler', section: 'risks' },
    { view: View.Resources, label: 'Ekip', section: 'team' },
];

const fmt = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
};

const ModernProjectHeader: React.FC<ModernProjectHeaderProps> = ({ project, ownerName, currentView, onNavigate, readOnly = false, onBack, exec, aiEnabled, onStatusReport, onWeeklyCheckup, onNewTask, onOpenWorkPackages, onOpenAutomation, onOpenReports, onOpenSettings, sections }) => {
    const [moreOpen, setMoreOpen] = useState(false);
    const moreMenuRef = useRef<HTMLDivElement>(null);
    useMenuKeys(moreMenuRef, moreOpen, () => setMoreOpen(false));
    const shows = (s?: ProjectSectionKey) => !s || !sections || sections.has(s);
    // Testler sekmesi test panosu kurulu projede; kurulmamışsa "Daha fazla" menüsünden açılır
    const tabs = TABS.filter(t => shows(t.section) && (t.view !== View.Tests || !!project.testBoard || currentView === View.Tests));

    const more: MoreItem[] = ([
        { key: 'goals', label: 'Hedefler', icon: 'target', view: View.Goals, section: 'goals' },
        ...(!exec ? [
            { key: 'requests', label: 'Müşteri istekleri', icon: 'inbox' as IconName, view: View.Requests },
            { key: 'notes', label: 'Günlük', icon: 'pen' as IconName, view: View.Notes },
        ] : []),
        { key: 'wp', label: "Epic'ler", icon: 'briefcase', run: onOpenWorkPackages, section: 'workPackages' },
        ...(!project.testBoard && !exec ? [{ key: 'tests', label: 'Testler', icon: 'check' as IconName, view: View.Tests, section: 'tests' as ProjectSectionKey }] : []),
        ...(onOpenAutomation && !exec ? [{ key: 'rules', label: 'Kural setleri', icon: 'refresh' as IconName, run: onOpenAutomation }] : []),
        ...(onWeeklyCheckup && !exec ? [{ key: 'checkup', label: 'Haftalık check-up', icon: 'calendarCheck' as IconName, run: onWeeklyCheckup }] : []),
        ...(onOpenReports && !exec ? [{ key: 'reports', label: 'Rapor otomasyonu', icon: 'send' as IconName, run: onOpenReports }] : []),
        ...(aiEnabled ? [{ key: 'ai', label: 'Asistan (tam ekran)', icon: 'message' as IconName, view: View.AI, section: 'assistant' as ProjectSectionKey }] : []),
        ...(onOpenSettings && !exec ? [{ key: 'settings', label: 'Ayarlar (Jira, sürüm, bileşen)', icon: 'sliders' as IconName, run: onOpenSettings }] : []),
    ] as MoreItem[]).filter(m => shows(m.section));
    const moreActive = more.find(m => m.view === currentView);

    const start = fmt(project.settings.projectStartDate);
    const rag = project.rag ? RAG_TONE[project.rag] : undefined;
    const meta = [ownerName || 'Sahip atanmadı', project.code, start ? `Başlangıç ${start}` : ''].filter(Boolean).join(' · ');

    return (
        <div className="m-project-header flex flex-col gap-4 mb-6">
            <div className="flex flex-col gap-1">
                <button type="button" onClick={onBack} className="m-project-back self-start inline-flex items-center min-h-[44px] -ml-2 pr-2 rounded-xl text-[17px] m-accent">
                    <Icon name="chevronLeft" size={24} strokeWidth={2.2} />
                    Portföy
                </button>
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div className="min-w-0 flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="m-project-title m-0 text-[34px] leading-tight font-bold tracking-[-0.02em] m-text">{project.name}</h1>
                            {rag && <span className={`inline-flex items-center h-7 px-3 rounded-full text-[13px] font-semibold ${rag.tone}`} title="PY'nin elle verdiği haftalık durum; hesaplanan sağlık Portföy ve Yönetim'de"><span className="font-medium">Haftalık durum:</span>&nbsp;{rag.label}</span>}
                            {!rag && <span className="inline-flex items-center h-7 px-3 rounded-full text-[13px] font-semibold m-tone-hold">{PROJECT_STATUS_LABEL[project.status]}</span>}
                            {/* Yazma yetkisi yoksa ekranda söylenir: düzenleme düğmelerinin neden olmadığı anlaşılsın */}
                            {readOnly && <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[13px] font-semibold m-tone-hold" title="Bu projeyi görüntüleyebilir, değiştiremezsiniz"><Icon name="eye" size={14} />Salt okunur</span>}
                        </div>
                        <p className="m-0 text-[15px] m-text-3">{meta}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <button type="button" className="m-btn m-btn-gray" onClick={onStatusReport}>
                            <Icon name="report" size={18} />
                            Durum raporu
                        </button>
                        {onNewTask && (
                            <button type="button" className="m-btn m-btn-primary" onClick={onNewTask}>
                                <Icon name="plus" size={18} strokeWidth={2.2} />
                                Yeni görev
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <SelectionStrip className="m-project-tabs m-segmented" role="tablist" label="Proje görünümleri" selection={currentView}>
                    {tabs.map(t => (
                        <button
                            key={t.view}
                            id={`m-tab-${t.view}`}
                            type="button"
                            role="tab"
                            aria-controls="m-project-panel"
                            aria-selected={currentView === t.view}
                            data-mobile-dock={t.view === View.Tasks || t.view === View.Kanban ? 'true' : undefined}
                            className="m-segment"
                            onClick={() => onNavigate(t.view)}
                        >
                            {t.label}
                        </button>
                    ))}
                    {more.length > 0 && <div className="relative" role="presentation">
                        {/* Sekme listesinin öğesi: menü açan sekme (ARIA: tab + aria-haspopup) */}
                        <button
                            id={moreActive ? `m-tab-${moreActive.view}` : 'm-tab-more'}
                            type="button"
                            role="tab"
                            aria-controls="m-project-panel"
                            className="m-segment"
                            aria-haspopup="menu"
                            aria-expanded={moreOpen}
                            aria-selected={!!moreActive}
                            onClick={() => setMoreOpen(o => !o)}
                            onKeyDown={e => { if (e.key === 'ArrowDown' && !moreOpen) { e.preventDefault(); setMoreOpen(true); } }}
                        >
                            {moreActive ? moreActive.label : 'Diğer'}
                            <Icon name="chevronDown" size={16} strokeWidth={2} />
                        </button>
                        {moreOpen && (
                            <>
                                
                                <div ref={moreMenuRef} role="menu" className="m-project-menu absolute left-0 top-full mt-2 w-60 m-surface m-pop rounded-2xl py-1.5 z-50">
                                    {more.map(m => (
                                        <button
                                            key={m.key}
                                            type="button"
                                            role="menuitem"
                                            onClick={() => { setMoreOpen(false); if (m.view !== undefined) onNavigate(m.view); else m.run?.(); }}
                                            className="m-row-link w-full flex items-center gap-3 min-h-[44px] px-3.5 text-[15px]"
                                        >
                                            <span className="m-text-3"><Icon name={m.icon} size={18} /></span>
                                            <span className="flex-1">{m.label}</span>
                                            {m.view === currentView && <span className="m-accent"><Icon name="check" size={18} strokeWidth={2.2} /></span>}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>}
                </SelectionStrip>
            </div>
        </div>
    );
};

export default ModernProjectHeader;
