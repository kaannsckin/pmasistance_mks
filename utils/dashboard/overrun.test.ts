import { describe, expect, it } from 'vitest';
import { Task, TaskStatus } from '../../types';
import { DEFAULT_WORKFLOW } from '../workflow';
import { applyFilter } from './data';
import { createWidget, WIDGET_BY_TYPE } from './model';
import { estimateOverruns, overrunThreshold } from './overrun';

const task = (id: string, extra: Partial<Task> = {}): Task => ({
    id, name: `Kayıt ${id}`, jiraId: `ORNEK-${id}`, availability: true, priority: 'Medium', version: 1, predecessor: null, unit: 'EMS', resourceName: 'Ayşe',
    time: { best: 1, avg: 1, worst: 1 }, notes: '', status: TaskStatus.InProgress, ...extra,
});

describe('tahmini aşan işler', () => {
    const tasks = [
        task('1', { originalEstimateHours: 8, actualHours: 10, jiraStatus: 'In Progress' }),           // tam %25: girmez
        task('2', { originalEstimateHours: 8, actualHours: 10.5, jiraStatus: 'Resolved', status: TaskStatus.Done }), // %31
        task('3', { originalEstimateHours: 4, actualHours: 12, jiraStatus: 'Closed', status: TaskStatus.Done }),   // %200
        task('4', { originalEstimateHours: 16, actualHours: 30, jiraStatus: 'In Review', labels: ['RC3'] }),    // %87,5
        task('5', { originalEstimateHours: 8, jiraStatus: 'Testing' }),                                        // harcanan yok
        task('6', { actualHours: 40 }),                                                                         // tahmin yok
        task('7', { originalEstimateHours: 0, actualHours: 3 }),                                                // tahmin sıfır
    ];

    it('%25\'ten fazla aşanlar, aşım oranına göre; tahmini ya da harcananı olmayan girmez', () => {
        const rows = estimateOverruns(tasks);
        expect(rows.map(r => r.task.id)).toEqual(['3', '4', '2']);
        expect(rows[0]).toMatchObject({ estimate: 4, spent: 12, overHours: 8, overPct: 200 });
        expect(estimateOverruns(tasks, 100).map(r => r.task.id)).toEqual(['3']);
        expect(estimateOverruns(tasks, 0).map(r => r.task.id)).toEqual(['3', '4', '2', '1']);
    });

    it('geçersiz eşik varsayılana döner', () => {
        expect(overrunThreshold(undefined)).toBe(25);
        expect(overrunThreshold(-5)).toBe(25);
        expect(overrunThreshold(NaN)).toBe(25);
        expect(overrunThreshold(40)).toBe(40);
    });

    it('bileşen süzgeci: etiket ve iş akışı durumu (eş adlar dahil)', () => {
        expect(estimateOverruns(applyFilter(tasks, { labels: ['rc3'] })).map(r => r.task.id)).toEqual(['4']);
        expect(estimateOverruns(applyFilter(tasks, { statuses: ['RESOLVED', 'CLOSED'] }, DEFAULT_WORKFLOW)).map(r => r.task.id)).toEqual(['3', '2']);
        expect(applyFilter([task('8', { jiraStatus: 'İncelemede' }), task('9', { jiraStatus: 'Testte' })], { statuses: ['IN REVIEW'] }).map(t => t.id)).toEqual(['8']);
    });

    it('katalogda: tam genişlik, ilk 10 satır, %25 eşik', () => {
        expect(WIDGET_BY_TYPE.get('estimateOverrun')).toMatchObject({ group: 'Listeler', size: 4 });
        expect(createWidget('estimateOverrun').config).toEqual({ overrunPct: 25, limit: 10 });
    });
});
