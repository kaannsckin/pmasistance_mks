import { describe, expect, it } from 'vitest';
import { createProject } from '../workspace';
import { rcOfLabels, rcWeeksOf } from './rcWeeks';

describe('rcWeeksOf', () => {
    it('adlı sprintin geliştirme, yayın (cuma–pazar) ve test haftası', () => {
        const p = createProject('ORN');
        p.settings = { ...p.settings, projectStartDate: '2026-11-16', sprintDuration: 1, globalTestDays: 5, parallelTest: true, sprintNames: { 1: 'RC1', 2: 'RC2', 3: 'RC3' } };
        const w = rcWeeksOf(p);
        const rc3 = w.get('RC3')!;
        const d = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
        expect([d(rc3.start), d(rc3.end), d(rc3.releaseFrom), d(rc3.releaseTo), d(rc3.testStart)]).toEqual(['2026-11-30', '2026-12-04', '2026-12-04', '2026-12-06', '2026-12-07']);
        expect(rcOfLabels(['DEMO', 'rc2'], w)?.version).toBe(2);
        expect(rcOfLabels(['DEMO'], w)).toBeUndefined();
    });
});
