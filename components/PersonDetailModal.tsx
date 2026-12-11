import React, { useEffect, useMemo, useState } from 'react';
import { WorkspaceData } from '../types';
import { MONTHS_TR, MONTH_INDEXES } from '../utils/allocations';
import { STATUS_LABELS, STATUS_COLORS } from '../constants';
import { addLeaveRange } from '../utils/availability';
import { DayRange, formatRange } from '../utils/calendarRange';
import { buildPersonProfile } from '../utils/personProfile';
import { DateRangeField } from './modern/DateRangePicker';
import { RISK_BAND_HEX, RISK_STATUS_LABELS } from '../utils/risks';
import DecimalInput from './DecimalInput';

interface PersonDetailModalProps {
  workspace: WorkspaceData;
  personId: string;
  canEditLeave?: boolean;
  onSetLeave?: (personId: string, year: number, month: number, aa: number, reason?: string) => void;
  /** Takvimden seçilen izni günleriyle yazar */
  onAddLeaveRange?: (personId: string, start: string, end: string) => void;
  onClose: () => void;
}

const fmt = (v: number): string => {
  if (Math.abs(v) < 0.005) return '0';
  return (Math.round(v * 100) / 100).toString().replace('.', ',');
};

const YEAR_RANGE = (() => {
  const y = new Date().getFullYear();
  return [y - 1, y, y + 1, y + 2];
})();

const PersonDetailModal: React.FC<PersonDetailModalProps> = ({ workspace, personId, canEditLeave = false, onSetLeave, onAddLeaveRange, onClose }) => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [showLeave, setShowLeave] = useState(false);
  const [leaveRange, setLeaveRange] = useState<DayRange | null>(null);
  const [leaveNote, setLeaveNote] = useState('');
  const rangePlan = useMemo(() => (leaveRange ? addLeaveRange(workspace.leaves || [], personId, leaveRange.start, leaveRange.end) : []), [leaveRange, workspace.leaves, personId]);

  // Esc ile kapat (kozmetik/hız)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const profile = useMemo(() => buildPersonProfile(workspace, personId, year), [workspace, personId, year]);
  const titleName = useMemo(() => {
    const t = workspace.titles.find(x => x.code === profile?.person.titleCode);
    return t ? `${t.code} — ${t.name}` : profile?.person.titleCode;
  }, [workspace.titles, profile]);

  if (!profile) return null;
  const { person, capacity, monthlyCapacity, monthlyLeave, annualLeave, monthlyPlan, monthlyActual, overMonths, byProject, tasks, risks } = profile;
  const overSet = new Set(overMonths);
  const maxMonth = Math.max(...monthlyPlan, ...monthlyActual, capacity, 0.1);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto border border-gray-100 dark:border-gray-700" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-white dark:bg-gray-900 px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center text-white text-sm font-semibold" style={{ backgroundColor: 'var(--app-primary)' }}>
              {person.firstName.charAt(0)}{person.lastName.charAt(0)}
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white">{person.firstName} {person.lastName}</h3>
              <p className="text-xs text-gray-400">
                {person.departmentCode}{titleName ? ` · ${titleName}` : ''}{person.sicil ? ` · Sicil ${person.sicil}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select value={year} onChange={e => setYear(parseInt(e.target.value, 10))} className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none">
              {YEAR_RANGE.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <button aria-label="Kapat" onClick={onClose} className="w-9 h-9 rounded-xl text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"><i aria-hidden="true" className="fa-solid fa-times"></i></button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Özet kutuları */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Aylık Kapasite', value: `${fmt(capacity)} AA` },
              { label: `${year} Plan`, value: `${fmt(profile.totalPlanAA)} AA` },
              { label: 'Gerçekleşen', value: `${fmt(profile.totalActualAA)} AA` },
              { label: 'Proje / Aşırı Ay', value: `${profile.projectCount} / ${overMonths.length}`, tone: overMonths.length > 0 ? 'red' : undefined },
            ].map(box => (
              <div key={box.label} className="bg-gray-50 dark:bg-gray-800/60 rounded-xl px-4 py-3">
                <p className="text-[11px] font-semibold text-gray-400 mb-1">{box.label}</p>
                <p className={`text-lg font-semibold ${box.tone === 'red' ? 'text-red-500' : 'text-gray-800 dark:text-white'}`}>{box.value}</p>
              </div>
            ))}
          </div>

          {/* Aylık doluluk (kapasite çizgili) */}
          <div>
            <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-300 mb-3">
              <i aria-hidden="true" className="fa-solid fa-gauge-high mr-2" style={{ color: 'var(--app-primary)' }}></i>
              Aylık Doluluk (tüm projeler, {year})
            </h4>
            <div className="flex items-end gap-1.5 h-32 px-1">
              {MONTHS_TR.map((m, i) => {
                const planH = (monthlyPlan[i] / maxMonth) * 100;
                const actualH = (monthlyActual[i] / maxMonth) * 100;
                const over = overSet.has(i + 1);
                const capH = (monthlyCapacity[i] / maxMonth) * 100;
                const hasLeave = monthlyLeave[i] > 0;
                return (
                  <div key={m} className="flex-1 flex flex-col items-center justify-end h-full group">
                    <div className="w-full flex items-end justify-center gap-0.5 h-full relative">
                      {/* Efektif kapasite çizgisi (izin düşülmüş) */}
                      <div
                        className="absolute -left-0.5 -right-0.5 border-t border-dashed border-gray-400/70 dark:border-gray-500/70 z-10"
                        style={{ bottom: `${Math.min(capH, 100)}%` }}
                        title={`Kapasite ${fmt(monthlyCapacity[i])} AA${hasLeave ? ` (izin −${fmt(monthlyLeave[i])})` : ''}`}
                      ></div>
                      <div className="w-2.5 rounded-t transition-all" style={{ height: `${planH}%`, backgroundColor: over ? '#ef4444' : 'var(--app-primary)' }} title={`Plan ${fmt(monthlyPlan[i])} AA`}></div>
                      <div className="w-2.5 rounded-t bg-emerald-500 transition-all" style={{ height: `${actualH}%` }} title={`Gerçekleşen ${fmt(monthlyActual[i])} AA`}></div>
                    </div>
                    <span className={`text-[9px] mt-1 ${hasLeave ? 'text-amber-500 font-semibold' : 'text-gray-400'}`} title={hasLeave ? `İzin −${fmt(monthlyLeave[i])} AA` : undefined}>
                      {m}{hasLeave ? '*' : ''}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center flex-wrap gap-4 mt-2 text-[11px] text-gray-400">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: 'var(--app-primary)' }}></span>Plan</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block bg-emerald-500"></span>Gerçekleşen</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block bg-red-500"></span>Kapasite aşımı</span>
              <span className="flex items-center gap-1.5"><span className="w-3 border-t border-dashed border-gray-400 inline-block"></span>Efektif kapasite</span>
              {annualLeave > 0 && <span className="text-amber-500 font-semibold">* izin ayı</span>}
            </div>
          </div>

          {/* Uygunluk / İzin */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-300">
                <i aria-hidden="true" className="fa-solid fa-plane-departure mr-2" style={{ color: 'var(--app-primary)' }}></i>
                Uygunluk & İzin ({year}){annualLeave > 0 ? <span className="text-amber-500 ml-1">· {fmt(annualLeave)} AA izin</span> : ''}
              </h4>
              {canEditLeave && onSetLeave && (
                <button onClick={() => setShowLeave(v => !v)} className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-300 hover:text-primary hover:border-primary/40 transition-colors">
                  <i aria-hidden="true" className={`fa-solid ${showLeave ? 'fa-check' : 'fa-pen'} mr-1`}></i>{showLeave ? 'Bitir' : 'İzin Gir'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
              {MONTH_INDEXES.map((mo, i) => {
                const leaveAA = monthlyLeave[i];
                const hasLeave = leaveAA > 0;
                return (
                  <div key={mo} className={`rounded-lg px-1 py-1.5 text-center ${hasLeave ? 'bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-800' : 'bg-gray-50 dark:bg-gray-800/60 border border-transparent'}`}>
                    <div className="text-[9px] font-semibold text-gray-400">{MONTHS_TR[i]}</div>
                    {showLeave && canEditLeave && onSetLeave ? (
                      <DecimalInput
                        max={1}
                        value={leaveAA || 0}
                        placeholder="0"
                        aria-label={`${MONTHS_TR[i]} izin AA`}
                        onValue={n => onSetLeave(person.id, year, mo, n)}
                        className="w-full mt-0.5 text-center text-[11px] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded px-0.5 py-0.5 focus:outline-none focus:border-primary"
                        title={`${MONTHS_TR[i]} izin AA (1 = tam ay)`}
                      />
                    ) : (
                      <div className={`text-[11px] font-semibold mt-0.5 ${hasLeave ? 'text-amber-600 dark:text-amber-300' : 'text-gray-300 dark:text-gray-600'}`}>
                        {hasLeave ? `−${fmt(leaveAA)}` : '—'}
                      </div>
                    )}
                    <div className="text-[9px] text-gray-400 mt-0.5" title="Efektif kapasite">{fmt(monthlyCapacity[i])}</div>
                  </div>
                );
              })}
            </div>
            {showLeave && canEditLeave && onSetLeave && (
              <div className="mt-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 p-3 space-y-2">
                <div className="text-[11px] font-semibold text-gray-500 dark:text-gray-300">Takvimden izin ekle</div>
                {/* Takvim seçici modern stil kabında açılır */}
                <div className="ui-modern flex flex-wrap items-center gap-2" style={{ background: 'transparent' }}>
                  <div className="flex-1 min-w-[220px]">
                    <DateRangeField value={leaveRange} onChange={r => { setLeaveRange(r); setLeaveNote(''); }} placeholder="İzin başlangıç – bitiş" ariaLabel="İzin aralığı" clearable />
                  </div>
                  <button type="button" className="m-btn m-btn-primary" disabled={!rangePlan.length} onClick={() => {
                    if (onAddLeaveRange && leaveRange) onAddLeaveRange(person.id, leaveRange.start, leaveRange.end);
                    else rangePlan.forEach(r => onSetLeave(person.id, r.year, r.month, r.aa));
                    setLeaveNote(`${formatRange(leaveRange)} izni eklendi.`);
                    setLeaveRange(null);
                  }}>Ekle</button>
                </div>
                {leaveRange && (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {rangePlan.length ? `${rangePlan.map(r => `${MONTHS_TR[r.month - 1]}${r.year !== year ? ` ${r.year}` : ''}: +${fmt(r.added)} AA`).join(' · ')} (hafta içi günlere göre; ay başına en fazla 1 AA)` : 'Seçilen aralıkta hafta içi gün yok.'}
                  </p>
                )}
                {leaveNote && <p className="text-[11px] text-emerald-600 dark:text-emerald-400">{leaveNote}</p>}
              </div>
            )}
            {showLeave && (
              <p className="text-[10px] text-gray-400 mt-2">İzin AA: 1 = tam ay yok, 0,5 = yarım ay. Takvimden eklenen izin hafta içi günlere göre AA'ya çevrilip mevcut izne eklenir. Efektif kapasite ve aşırı-tahsis anında güncellenir.</p>
            )}
          </div>

          {/* Proje kırılımı */}
          <div>
            <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-300 mb-3">
              <i aria-hidden="true" className="fa-solid fa-folder-open mr-2" style={{ color: 'var(--app-primary)' }}></i>
              Proje Dağılımı ({year} Plan AA)
            </h4>
            {byProject.length === 0 ? (
              <p className="text-xs text-gray-400">Bu yıl için tahsis yok.</p>
            ) : (
              <div className="space-y-2">
                {byProject.map(row => (
                  <div key={row.projectId} className="flex items-center gap-3">
                    <span className="w-40 flex-none text-xs font-semibold text-gray-600 dark:text-gray-300 truncate" title={row.projectName}>
                      {row.projectName}{row.role ? <span className="text-gray-400 font-normal"> · {row.role}</span> : ''}
                    </span>
                    <div className="flex-1 h-2.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${(row.total / (byProject[0].total || 1)) * 100}%`, backgroundColor: 'var(--app-primary)' }}></div>
                    </div>
                    <span className="w-16 flex-none text-right text-xs font-semibold" style={{ color: 'var(--app-primary)' }}>{fmt(row.total)} AA</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Roller */}
          {person.roles.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-300 mb-2">
                <i aria-hidden="true" className="fa-solid fa-id-badge mr-2" style={{ color: 'var(--app-primary)' }}></i>Roller
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {person.roles.map(r => (
                  <span key={r} className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">{r}</span>
                ))}
              </div>
            </div>
          )}

          {/* Görevler */}
          <div>
            <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-300 mb-3">
              <i aria-hidden="true" className="fa-solid fa-list-check mr-2" style={{ color: 'var(--app-primary)' }}></i>
              Üzerindeki Görevler ({tasks.length})
            </h4>
            {tasks.length === 0 ? (
              <p className="text-xs text-gray-400">Bu kişiye atanmış görev bulunamadı (görev "Kaynak Adı" ile eşleşir).</p>
            ) : (
              <div className="space-y-1.5">
                {tasks.map(t => (
                  <div key={`${t.projectId}-${t.taskId}`} className="flex items-center gap-3 bg-gray-50 dark:bg-gray-800/60 rounded-lg px-3 py-2">
                    <span className="w-2 h-2 rounded-full flex-none" style={{ backgroundColor: STATUS_COLORS[t.status] }}></span>
                    <span className="flex-1 text-xs text-gray-700 dark:text-gray-200 truncate" title={t.taskName}>{t.taskName}</span>
                    <span className="text-[11px] text-gray-400 flex-none">{t.projectName}</span>
                    <span className="text-[11px] font-semibold flex-none" style={{ color: STATUS_COLORS[t.status] }}>{STATUS_LABELS[t.status]}</span>
                    {t.overdue && <span className="text-[10px] font-semibold text-red-500 flex-none"><i aria-hidden="true" className="fa-solid fa-calendar-xmark mr-1"></i>gecikmiş</span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sahibi Olduğu Riskler */}
          <div>
            <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-300 mb-3">
              <i aria-hidden="true" className="fa-solid fa-shield-halved mr-2" style={{ color: 'var(--app-primary)' }}></i>
              Sahibi Olduğu Riskler ({risks.length})
            </h4>
            {risks.length === 0 ? (
              <p className="text-xs text-gray-400">Bu kişiye atanmış risk yok (risk sahibi havuzdan seçilir).</p>
            ) : (
              <div className="space-y-1.5">
                {risks.map(r => (
                  <div key={`${r.projectId}-${r.riskId}`} className={`flex items-center gap-3 bg-gray-50 dark:bg-gray-800/60 rounded-lg px-3 py-2 ${r.status === 'closed' ? 'opacity-50' : ''}`}>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md text-white flex-none" style={{ backgroundColor: RISK_BAND_HEX[r.band] }} title="Risk skoru (olasılık × etki)">{r.score}</span>
                    <span className="flex-1 text-xs text-gray-700 dark:text-gray-200 truncate" title={r.title}>{r.title}</span>
                    <span className="text-[11px] text-gray-400 flex-none">{r.projectName}</span>
                    <span className="text-[11px] font-semibold text-gray-400 flex-none">{RISK_STATUS_LABELS[r.status]}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PersonDetailModal;
