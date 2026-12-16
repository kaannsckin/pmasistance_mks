import { describe, expect, it } from 'vitest';
import { AJAN_PANELI_SEMA_MIN, AJAN_PANELI_SEMA_SURUMU, semaUyumu } from './surum.ts';

describe('semaUyumu', () => {
    it('bu uygulamanın kendi şeması uyumludur', () => {
        expect(AJAN_PANELI_SEMA_MIN).toBeLessThanOrEqual(AJAN_PANELI_SEMA_SURUMU);
        expect(semaUyumu({ schema_version: AJAN_PANELI_SEMA_SURUMU, min_client_schema: 1 })).toEqual({ durum: 'uyumlu', sunucu: AJAN_PANELI_SEMA_SURUMU });
    });

    it('eklemeli migration sonrası eski uygulama çalışmayı sürdürür', () => {
        expect(semaUyumu({ schema_version: 7, min_client_schema: 2 }, 2, 1)).toEqual({ durum: 'uyumlu', sunucu: 7 });
    });

    it('sunucu istemci alt sınırını aşarsa uygulama güncellenmeli', () => {
        expect(semaUyumu({ schema_version: 7, min_client_schema: 5 }, 4, 1)).toEqual({ durum: 'uygulama-eski', sunucu: 7, gereken: 5 });
    });

    it('sunucu uygulamanın gereğinden eskiyse migration uygulanmalı', () => {
        expect(semaUyumu({ schema_version: 2, min_client_schema: 1 }, 5, 3)).toEqual({ durum: 'sunucu-eski', sunucu: 2, gereken: 3 });
    });

    it('alt sınır sütunu olmayan sunucu (şema 1) her istemciyi kabul eder', () => {
        expect(semaUyumu({ schema_version: 1 }, 2, 1)).toEqual({ durum: 'uyumlu', sunucu: 1 });
    });

    it('okunamayan sürüm uyumsuz sayılır', () => {
        for (const meta of [null, undefined, 'x', {}, { schema_version: '2' }, { schema_version: 0 }, { schema_version: 1.5 }, { schema_version: 2, min_client_schema: 'x' }]) {
            expect(semaUyumu(meta), JSON.stringify(meta)).toEqual({ durum: 'bilinmiyor' });
        }
    });
});
