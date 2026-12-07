import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchJiraTimesheet } from './integrations';

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('worklog okuma hız sınırı', () => {
    it('429 yanıtında retry-after kadar bekleyip yeniden dener', async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(reply(429, { error: 'Çok fazla istek; biraz sonra tekrar deneyin.' }, { 'retry-after': '2' }))
            .mockResolvedValueOnce(reply(200, { entries: [{ issueKey: 'NB-1', date: '2026-01-05', hours: 2 }] }));
        vi.stubGlobal('fetch', fetchMock);
        const pending = fetchJiraTimesheet({ projectKey: 'NB', from: '2026-01-01', to: '2026-01-31', timeZone: 'Europe/Istanbul' }, 'none');
        await vi.advanceTimersByTimeAsync(1999);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        await expect(pending).resolves.toEqual([{ issueKey: 'NB-1', date: '2026-01-05', hours: 2 }]);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('sınır sürerse birkaç denemeden sonra hatayı bildirir', async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn().mockImplementation(async () => reply(429, { error: 'Çok fazla istek; biraz sonra tekrar deneyin.' }, { 'retry-after': '1' }));
        vi.stubGlobal('fetch', fetchMock);
        const pending = fetchJiraTimesheet({ projectKey: 'NB', from: '2026-01-01', to: '2026-01-31', timeZone: 'Europe/Istanbul' }, 'none');
        const assertion = expect(pending).rejects.toThrow('Çok fazla istek');
        await vi.advanceTimersByTimeAsync(10_000);
        await assertion;
        expect(fetchMock).toHaveBeenCalledTimes(4);
    });
});
