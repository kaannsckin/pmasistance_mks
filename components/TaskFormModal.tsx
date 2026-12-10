
import { workflowOptions, workflowValue } from '../utils/workflow';
import { missingRequiredFields } from '../utils/projectScheme';
import { defaultAssigneeFor } from '../utils/projectLists';
import React, { useState, useEffect, useMemo } from 'react';
import { EMBED_SYSTEM, parsePertEstimate, pertEstimatePrompt } from '../utils/ai/embedded';
import { AiButton, AiErrorNote, useAiRun } from './assistant/AiButton';
import { Task, Resource, TaskStatus, Objective, Person, WorkPackage, ProjectScheme, ProjectComponent, ProjectVersion } from '../types';
import { activeVersion } from '../utils/projectOverview';
import DecimalInput from './DecimalInput';

interface TaskFormModalProps {
  task: Task | null;
  resources: Resource[];
  people: Person[];
  workPackages: WorkPackage[];
  tasks: Task[];
  objectives: Objective[];
  onClose: () => void;
  onSave: (task: Task) => void;
  /** Admin'in projeye atadığı yapılandırma: iş akışı ve zorunlu alanlar */
  scheme?: ProjectScheme;
  projectComponents?: ProjectComponent[];
  projectVersions?: ProjectVersion[];
}

const TaskFormModal: React.FC<TaskFormModalProps> = ({ task, resources, people, workPackages, tasks, objectives, onClose, onSave, scheme, projectComponents = [], projectVersions = [] }) => {
  const wf = scheme?.workflow;
  const initial = wf?.statuses.find(x => x.key === wf.initial);
  const [missing, setMissing] = useState<string[]>([]);
  const [formData, setFormData] = useState<Omit<Task, 'id' | 'availability'>>({
    name: '',
    priority: 'Medium',
    // Varsayılan sürüm, proje kartının "Şu anki sürüm"üyle aynıdır (UI-AKS-01)
    version: activeVersion(tasks) ?? 1,
    predecessor: null,
    unit: '',
    resourceName: '',
    time: { best: 0, avg: 0, worst: 0 },
    jiraId: '',
    notes: '',
    status: initial?.category ?? TaskStatus.ToDo,
    ...(initial ? { jiraStatus: initial.key } : {}),
    labels: [],
    includeInSprints: true,
    keyResultId: undefined,
    workPackageId: undefined,
  });

  const [selectedObjectiveId, setSelectedObjectiveId] = useState<string>('');
  const ai = useAiRun();
  const [aiRationale, setAiRationale] = useState<string | null>(null);

  const estimateWithAi = async () => {
    const est = await ai.run(EMBED_SYSTEM, pertEstimatePrompt({ name: formData.name, notes: formData.notes }, tasks), parsePertEstimate);
    if (est) {
      setFormData(prev => ({ ...prev, time: { best: est.best, avg: est.avg, worst: est.worst } }));
      setAiRationale(est.rationale || 'AI tahmini uygulandı.');
    }
  };

  const inputStyle = "bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-50 sm:text-sm rounded-md focus:ring-primary focus:border-primary focus:outline-none py-2 px-3";


  useEffect(() => {
    if (task) {
      setFormData({
        name: task.name,
        priority: task.priority,
        version: task.version,
        predecessor: task.predecessor,
        unit: task.unit,
        resourceName: task.resourceName,
        time: { ...task.time },
        jiraId: task.jiraId,
        notes: task.notes,
        status: task.status,
        jiraStatus: task.jiraStatus,
        components: task.components,
        fixVersion: task.fixVersion,
        labels: task.labels || [],
        includeInSprints: task.includeInSprints ?? true,
        keyResultId: task.keyResultId,
        workPackageId: task.workPackageId,
      });

      if (task.keyResultId) {
        const parentObjective = objectives.find(obj => obj.keyResults.some(kr => kr.id === task.keyResultId));
        setSelectedObjectiveId(parentObjective?.id || '');
      } else {
        setSelectedObjectiveId('');
      }

    } else {
        setFormData({
            name: '', priority: 'Medium', version: activeVersion(tasks) ?? 1, predecessor: null,
            unit: '', resourceName: resources.length > 0 ? resources[0].name : '', 
            time: { best: 0, avg: 0, worst: 0 }, jiraId: '', notes: '', status: TaskStatus.ToDo,
            labels: [],
            includeInSprints: true,
            keyResultId: undefined,
        });
        setSelectedObjectiveId('');
    }
  }, [task, resources, objectives]);

  // Havuz kişileri (Jira gibi) — proje kaynağı olmayanlar ayrı grupta önerilir
  const poolCandidates = useMemo(() => {
    const existing = new Set(resources.map(r => r.name.trim().toLocaleLowerCase('tr-TR')));
    return people
      .map(p => ({ id: p.id, name: `${p.firstName} ${p.lastName}`.trim(), unit: p.departmentCode || '' }))
      .filter(p => p.name && !existing.has(p.name.toLocaleLowerCase('tr-TR')))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }, [people, resources]);

  useEffect(() => {
    if (formData.resourceName) {
        const selectedResource = resources.find(r => r.name === formData.resourceName);
        if (selectedResource && formData.unit !== selectedResource.unit) {
            setFormData(prev => ({ ...prev, unit: selectedResource.unit }));
            return;
        }
        // Havuzdan seçilen kişi için birimi bölüm kodundan doldur
        const poolPerson = poolCandidates.find(p => p.name === formData.resourceName);
        if (poolPerson && poolPerson.unit && formData.unit !== poolPerson.unit) {
            setFormData(prev => ({ ...prev, unit: poolPerson.unit }));
        }
    }
  }, [formData.resourceName, resources, poolCandidates]); // eslint-disable-line react-hooks/exhaustive-deps

  const availableKeyResults = useMemo(() => {
    if (!selectedObjectiveId) return [];
    const selectedObjective = objectives.find(obj => obj.id === selectedObjectiveId);
    return selectedObjective ? selectedObjective.keyResults : [];
  }, [selectedObjectiveId, objectives]);


  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  // Ondalık süre: "1,5" ve "1.5" (UI-KRC-05)
  const setTime = (key: keyof Task['time']) => (n: number) => setFormData(prev => ({ ...prev, time: { ...prev.time, [key]: n } }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const miss = scheme ? missingRequiredFields(scheme, formData) : [];
    setMissing(miss);
    if (miss.length) return;
    const taskToSave: Task = {
      ...formData,
      id: task ? task.id : new Date().toISOString(),
      availability: formData.time.avg > 0,
    };
    onSave(taskToSave);
  };

  const predecessorOptions = tasks.filter(t => t.id !== (task?.id || ''));

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-40 flex justify-center items-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center p-4 border-b dark:border-gray-700">
          <h2 className="text-xl font-bold text-black dark:text-white">{task ? 'Görevi Düzenle' : 'Yeni Görev Ekle'}</h2>
          <button aria-label="Kapat" onClick={onClose} className="text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 dark:hover:bg-gray-600 dark:hover:text-white rounded-lg text-sm p-1.5 ml-auto inline-flex items-center">
             <i aria-hidden="true" className="fa-solid fa-times w-5 h-5"></i>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4">
          
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-black dark:text-white">Görev Adı</label>
            <input type="text" name="name" id="name" value={formData.name} onChange={handleChange} required className={`mt-1 block w-full ${inputStyle}`} />
          </div>

          <div>
            <label htmlFor="jiraId" className="block text-sm font-medium text-black dark:text-white">Jira Kayıt No</label>
            <input type="text" name="jiraId" id="jiraId" value={formData.jiraId} onChange={handleChange} className={`mt-1 block w-full ${inputStyle}`} />
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <div>
              <label htmlFor="resourceName" className="block text-sm font-medium text-black dark:text-white">Atanan Kişi (havuzdan)</label>
              <select name="resourceName" id="resourceName" value={formData.resourceName} onChange={handleChange} required className={`mt-1 block w-full ${inputStyle}`}>
                <option value="" disabled>Kişi Seçin…</option>
                {resources.length > 0 && (
                  <optgroup label="Proje Kaynakları">
                    {resources.map(r => <option key={r.id} value={r.name}>{r.name}</option>)}
                  </optgroup>
                )}
                {poolCandidates.length > 0 && (
                  <optgroup label="Havuz (Personel)">
                    {poolCandidates.map(p => <option key={p.id} value={p.name}>{p.name}{p.unit ? ` (${p.unit})` : ''}</option>)}
                  </optgroup>
                )}
              </select>
            </div>
            <div>
              <label htmlFor="unit" className="block text-sm font-medium text-black dark:text-white">Birim</label>
              <input type="text" name="unit" id="unit" value={formData.unit} onChange={handleChange} className={`mt-1 block w-full ${inputStyle}`} />
            </div>
          </div>

          <div>
            <label htmlFor="workPackageId" className="block text-sm font-medium text-black dark:text-white">İş Paketi</label>
            <select
              name="workPackageId"
              id="workPackageId"
              value={formData.workPackageId || ''}
              onChange={e => setFormData(prev => ({ ...prev, workPackageId: e.target.value || undefined }))}
              disabled={workPackages.length === 0}
              className={`mt-1 block w-full disabled:opacity-50 ${inputStyle}`}
            >
              <option value="">{workPackages.length === 0 ? 'İş paketi tanımlı değil' : 'İş paketi atanmamış'}</option>
              {workPackages.map(wp => <option key={wp.id} value={wp.id}>{wp.name}</option>)}
            </select>
          </div>

          <div className="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-4">
            <h3 className="text-xs font-bold text-gray-500 dark:text-gray-300">Stratejik Hedef (OKR)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                  <label htmlFor="objective" className="block text-sm font-medium text-black dark:text-white mb-1">Hedef</label>
                  <select 
                    id="objective"
                    value={selectedObjectiveId}
                    onChange={(e) => {
                      setSelectedObjectiveId(e.target.value);
                      setFormData(prev => ({ ...prev, keyResultId: undefined }));
                    }}
                    className={`block w-full ${inputStyle}`}
                  >
                      <option value="">Hedefe Bağlı Değil</option>
                      {objectives.map(obj => <option key={obj.id} value={obj.id}>{obj.name}</option>)}
                  </select>
              </div>
              <div>
                  <label htmlFor="keyResultId" className="block text-sm font-medium text-black dark:text-white mb-1">Anahtar Sonuç</label>
                  <select 
                    name="keyResultId" 
                    id="keyResultId"
                    value={formData.keyResultId || ''} 
                    onChange={handleChange}
                    disabled={!selectedObjectiveId}
                    className={`block w-full disabled:bg-gray-100 disabled:cursor-not-allowed ${inputStyle}`}
                  >
                      <option value="">Sonuç Seçin</option>
                      {availableKeyResults.map(kr => <option key={kr.id} value={kr.id}>{kr.name}</option>)}
                  </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <div>
              <label htmlFor="priority" className="block text-sm font-medium text-black dark:text-white">Öncelik</label>
              <select name="priority" id="priority" value={formData.priority} onChange={handleChange} className={`mt-1 block w-full ${inputStyle}`}>
                <option>Blocker</option><option>High</option><option>Medium</option><option>Low</option>
              </select>
            </div>
             <div>
              <label htmlFor="status" className="block text-sm font-medium text-black dark:text-white">Durum</label>
              <select name="status" id="status" value={workflowValue(formData, wf)} className={`mt-1 block w-full ${inputStyle}`}
                onChange={e => { const s = workflowOptions([formData, ...(tasks || [])], wf, task || undefined).flatMap(g => g.statuses).find(x => x.key === e.target.value); if (s) setFormData(prev => ({ ...prev, status: s.category, jiraStatus: s.key })); }}>
                {workflowOptions([formData, ...(tasks || [])], wf, task || undefined).map(g => (
                  <optgroup key={g.category} label={g.label}>{g.statuses.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</optgroup>
                ))}
              </select>
            </div>
          </div>
          {(projectComponents.length > 0 || projectVersions.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="component" className="block text-sm font-medium text-black dark:text-white">Bileşen</label>
              <select id="component" value={formData.components?.[0] || ''} className={`mt-1 block w-full ${inputStyle}`}
                onChange={e => { const n = e.target.value; const lead = n && !formData.resourceName ? defaultAssigneeFor(projectComponents, [n]) : undefined; setFormData(prev => ({ ...prev, components: n ? [n] : undefined, ...(lead ? { resourceName: lead } : {}) })); }}>
                <option value="">Belirtilmedi</option>
                {[...new Set([...projectComponents.map(c => c.name), ...(formData.components || [])])].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="fixVersion" className="block text-sm font-medium text-black dark:text-white">Hedef sürüm</label>
              <select id="fixVersion" value={formData.fixVersion || ''} className={`mt-1 block w-full ${inputStyle}`} onChange={e => setFormData(prev => ({ ...prev, fixVersion: e.target.value || undefined }))}>
                <option value="">Belirtilmedi</option>
                {[...new Set([...projectVersions.filter(v => v.status === 'unreleased').map(v => v.name), ...(formData.fixVersion ? [formData.fixVersion] : [])])].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <div>
              <label htmlFor="version" className="block text-sm font-medium text-black dark:text-white">Sprint</label>
              <input type="number" name="version" id="version" value={formData.version} onChange={handleChange} min="0" className={`mt-1 block w-full ${inputStyle}`} />
            </div>
             <div>
              <label htmlFor="predecessor" className="block text-sm font-medium text-black dark:text-white">Öncül Görev</label>
              <select name="predecessor" id="predecessor" value={formData.predecessor || ''} onChange={handleChange} className={`mt-1 block w-full ${inputStyle}`}>
                <option value="">Yok</option>
                {predecessorOptions.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-sm font-medium text-black dark:text-white">Zaman Tahmini (Gün)</label>
              {ai.available && (
                <AiButton size="sm" label="AI ile tahmin et" loading={ai.loading} onClick={estimateWithAi} disabled={!formData.name.trim()} title="Görev adı/açıklaması ve projedeki benzer görevlerin tahminlerinden PERT süresi önerir" />
              )}
            </div>
            <div className="grid grid-cols-3 gap-4 mt-1">
                <DecimalInput name="best" aria-label="En iyi (gün)" value={formData.time.best} onValue={setTime('best')} placeholder="En İyi" className={`w-full ${inputStyle}`} />
                <DecimalInput name="avg" aria-label="Ortalama (gün)" value={formData.time.avg} onValue={setTime('avg')} placeholder="Ortalama" className={`w-full ${inputStyle}`} />
                <DecimalInput name="worst" aria-label="En kötü (gün)" value={formData.time.worst} onValue={setTime('worst')} placeholder="En Kötü" className={`w-full ${inputStyle}`} />
            </div>
            {aiRationale && <p className="mt-1.5 text-[11px] text-indigo-600 dark:text-indigo-300"><i aria-hidden="true" className="fa-solid fa-wand-magic-sparkles mr-1"></i>{aiRationale} <span className="text-gray-400">(değerleri değiştirebilirsiniz)</span></p>}
            <div className="mt-1.5"><AiErrorNote message={ai.error} onClose={() => ai.setError(null)} /></div>
          </div>

          <div>
            <label htmlFor="labels" className="block text-sm font-medium text-black dark:text-white">Etiketler (virgülle ayırın)</label>
            <input 
                type="text" 
                name="labels" 
                id="labels" 
                value={formData.labels?.join(', ') || ''} 
                onChange={e => setFormData(prev => ({ ...prev, labels: e.target.value.split(',').map(s => s.trim()).filter(Boolean) }))} 
                className={`mt-1 block w-full ${inputStyle}`} 
            />
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-black dark:text-white">Açıklama / Notlar</label>
            <textarea name="notes" id="notes" value={formData.notes} onChange={handleChange} rows={3} className={`mt-1 block w-full ${inputStyle}`}></textarea>
          </div>
          
          <div>
            <div className="flex items-center">
              <input
                id="includeInSprints"
                name="includeInSprints"
                type="checkbox"
                checked={formData.includeInSprints}
                onChange={e => setFormData(prev => ({ ...prev, includeInSprints: e.target.checked }))}
                className="h-4 w-4 text-primary focus:ring-primary border-gray-300 rounded"
              />
              <label htmlFor="includeInSprints" className="ml-2 block text-sm text-gray-900 dark:text-gray-100">
                Sprint planlamasına dahil et
              </label>
            </div>
          </div>

        </form>
        <div className="flex justify-end items-center p-4 border-t dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
          {missing.length > 0 && <span role="alert" className="flex-1 text-sm text-red-600">Zorunlu alan eksik: {missing.join(', ')}</span>}
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-md border dark:border-gray-600 mr-2 hover:bg-gray-100 dark:hover:bg-gray-700">İptal</button>
          <button type="submit" onClick={handleSubmit} className="px-4 py-2 rounded-md bg-primary text-white hover:opacity-90">Kaydet</button>
        </div>
      </div>
    </div>
  );
};

export default TaskFormModal;