import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    authErrorMessage, normalizeTotpCode, resolveStage, signIn, signOut, startEnrollment, TOTP_ISSUER, verifyTotp,
    type AgentPanelAuthClient,
} from './auth';
import { AGENT_PANEL_AUTH_STORAGE_KEY } from './connection';
import { AJAN_PANELI_SEMA_MIN, AJAN_PANELI_SEMA_SURUMU } from '../../agent-panel/supabase/functions/_shared/core/surum.ts';

type Factor = { id: string; factor_type: string; status: 'verified' | 'unverified' };
const totp = (id: string, status: Factor['status'] = 'verified'): Factor => ({ id, factor_type: 'totp', status });

/** Sahte istemci: yalnız auth.ts'nin kullandığı uçlar; her çağrı kaydedilir. */
const sahte = (o: { oturum?: boolean; aal?: 'aal1' | 'aal2'; faktorler?: Factor[]; meta?: unknown; hata?: Record<string, unknown> } = {}) => {
    const sonuc = (ad: string, data: unknown) => async (..._girdi: unknown[]) => ({ data: o.hata?.[ad] ? null : data, error: o.hata?.[ad] ?? null });
    const session = o.oturum === false ? null : { user: { email: 'kisi@example.org', factors: o.faktorler ?? [] } };
    const auth = {
        getSession: vi.fn(sonuc('getSession', { session })),
        signInWithPassword: vi.fn(sonuc('signInWithPassword', {})),
        signOut: vi.fn(sonuc('signOut', {})),
        mfa: {
            getAuthenticatorAssuranceLevel: vi.fn(sonuc('aal', { currentLevel: o.aal ?? 'aal1' })),
            listFactors: vi.fn(sonuc('listFactors', { all: o.faktorler ?? [] })),
            unenroll: vi.fn(sonuc('unenroll', {})),
            enroll: vi.fn(sonuc('enroll', { id: 'yeni', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'GIZLIANAHTAR' } })),
            challengeAndVerify: vi.fn(sonuc('verify', {})),
        },
    };
    const rpc = vi.fn(sonuc('rpc', 'ws-1'));
    const metaOku = vi.fn(sonuc('meta', o.meta === undefined ? { schema_version: AJAN_PANELI_SEMA_SURUMU, min_client_schema: 1 } : o.meta));
    const from = vi.fn((tablo: string) => ({ select: (sutunlar: string) => ({ maybeSingle: () => metaOku(tablo, sutunlar) }) }));
    return { client: { auth, rpc, from } as unknown as AgentPanelAuthClient, auth, rpc, from, metaOku };
};

afterEach(() => { vi.unstubAllGlobals(); });

describe('resolveStage', () => {
    it('oturum yoksa giriş; başka istek yok', async () => {
        const s = sahte({ oturum: false });
        expect(await resolveStage(s.client)).toEqual({ kind: 'signedOut' });
        expect(s.auth.mfa.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
        expect(s.rpc).not.toHaveBeenCalled();
        expect(s.from).not.toHaveBeenCalled();
    });

    it('aal1 ve doğrulanmış TOTP yoksa kayıt; veri isteği yok', async () => {
        const s = sahte({ faktorler: [totp('yarim', 'unverified'), { id: 'tel', factor_type: 'phone', status: 'verified' }] });
        expect(await resolveStage(s.client)).toEqual({ kind: 'enroll' });
        expect(s.rpc).not.toHaveBeenCalled();
        expect(s.from).not.toHaveBeenCalled();
    });

    it('aal1 ve doğrulanmış TOTP varsa yalnız doğrulama; veri isteği yok', async () => {
        const s = sahte({ faktorler: [totp('yarim', 'unverified'), totp('f1')] });
        expect(await resolveStage(s.client)).toEqual({ kind: 'verify', factorId: 'f1' });
        expect(s.rpc).not.toHaveBeenCalled();
        expect(s.from).not.toHaveBeenCalled();
    });

    it('aal2 ise önce şema uyumu okunur, ardından çalışma alanı kurulur ya da bulunur', async () => {
        const s = sahte({ aal: 'aal2', faktorler: [totp('f1')] });
        expect(await resolveStage(s.client)).toEqual({ kind: 'ready', workspaceId: 'ws-1', email: 'kisi@example.org', schema: AJAN_PANELI_SEMA_SURUMU });
        expect(s.metaOku).toHaveBeenCalledWith('meta', '*');
        expect(s.rpc).toHaveBeenCalledTimes(1);
        expect(s.rpc).toHaveBeenCalledWith('bootstrap_workspace');
        expect(s.metaOku.mock.invocationCallOrder[0]).toBeLessThan(s.rpc.mock.invocationCallOrder[0]);
    });

    it('şema uyumsuzsa başka veri istenmez', async () => {
        for (const [meta, ileti] of [
            [{ schema_version: 9, min_client_schema: 9 }, /PlanAsistan'ı güncelleyin/],
            [{ schema_version: AJAN_PANELI_SEMA_MIN - 1, min_client_schema: 1 }, /sunucusu bu uygulamadan eski/],
            [null, /şema sürümü okunamadı/],
            [{ schema_version: 'iki' }, /şema sürümü okunamadı/],
        ] as const) {
            const s = sahte({ aal: 'aal2', meta });
            const sonuc = await resolveStage(s.client);
            expect(sonuc.kind, JSON.stringify(meta)).toBe('incompatible');
            expect('message' in sonuc && sonuc.message).toMatch(ileti);
            expect(s.rpc).not.toHaveBeenCalled();
        }
    });

    it('şema kurulu değilse anlaşılır hata, çalışma alanı istenmez', async () => {
        const s = sahte({ aal: 'aal2', hata: { meta: { code: 'PGRST205', message: 'Could not find the table' } } });
        expect(authErrorMessage(await resolveStage(s.client).catch(e => e))).toMatch(/şeması kurulu değil/);
        expect(s.rpc).not.toHaveBeenCalled();
        const fonksiyonYok = sahte({ aal: 'aal2', hata: { rpc: { code: 'PGRST202', message: 'Could not find the function' } } });
        expect(authErrorMessage(await resolveStage(fonksiyonYok.client).catch(e => e))).toMatch(/şeması kurulu değil/);
    });
});

describe('giriş ve doğrulama', () => {
    it('e-postayı kırpar, ardından adımı çözer', async () => {
        const s = sahte();
        expect(await signIn(s.client, '  kisi@example.org ', 'p a r o l a')).toEqual({ kind: 'enroll' });
        expect(s.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'kisi@example.org', password: 'p a r o l a' });
    });

    it('yanlış parolayı Türkçe iletir', async () => {
        const s = sahte({ hata: { signInWithPassword: { code: 'invalid_credentials', message: 'Invalid login credentials' } } });
        expect(authErrorMessage(await signIn(s.client, 'kisi@example.org', 'x').catch(e => e))).toBe('E-posta ya da parola yanlış.');
    });

    it('kod doğrulanınca adımı yeniden çözer', async () => {
        const s = sahte({ aal: 'aal2', faktorler: [totp('f1')] });
        expect((await verifyTotp(s.client, 'f1', '123456')).kind).toBe('ready');
        expect(s.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f1', code: '123456' });
        const yanlis = sahte({ hata: { verify: { code: 'mfa_verification_failed' } } });
        expect(authErrorMessage(await verifyTotp(yanlis.client, 'f1', '000000').catch(e => e))).toMatch(/Kod doğrulanamadı/);
        expect(yanlis.rpc).not.toHaveBeenCalled();
    });

    it('kayıtta yarım kalmış TOTP kayıtlarını siler, ötekilere dokunmaz', async () => {
        const s = sahte({ faktorler: [totp('yarim1', 'unverified'), totp('tamam'), { id: 'tel', factor_type: 'phone', status: 'unverified' }, totp('yarim2', 'unverified')] });
        expect(await startEnrollment(s.client)).toEqual({ factorId: 'yeni', qrCode: 'data:image/svg+xml;utf-8,<svg/>', secret: 'GIZLIANAHTAR' });
        expect(s.auth.mfa.unenroll.mock.calls).toEqual([[{ factorId: 'yarim1' }], [{ factorId: 'yarim2' }]]);
        expect(s.auth.mfa.enroll).toHaveBeenCalledWith({ factorType: 'totp', issuer: TOTP_ISSUER });
        expect(s.rpc).not.toHaveBeenCalled();
    });

    it('beklenmeyen QR biçimini göstermez', async () => {
        const s = sahte();
        s.auth.mfa.enroll.mockResolvedValueOnce({ data: { id: 'yeni', totp: { qr_code: 'javascript:alert(1)', secret: 'K' } }, error: null });
        expect((await startEnrollment(s.client)).qrCode).toBe('');
    });

    it('çıkış yalnız bu cihazda; sunucuya ulaşılamazsa yerel oturum yine silinir', async () => {
        const depo = new Map([[AGENT_PANEL_AUTH_STORAGE_KEY, 'oturum'], ['baska', 'kalir']]);
        vi.stubGlobal('localStorage', {
            get length() { return depo.size; }, key: (i: number) => [...depo.keys()][i] ?? null,
            getItem: (k: string) => depo.get(k) ?? null, setItem: (k: string, v: string) => depo.set(k, v), removeItem: (k: string) => depo.delete(k),
        });
        const s = sahte();
        await signOut(s.client);
        expect(s.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
        expect(depo.has(AGENT_PANEL_AUTH_STORAGE_KEY)).toBe(true); // başarıda silmeyi Supabase yapar
        await signOut(sahte({ hata: { signOut: { name: 'AuthRetryableFetchError' } } }).client);
        expect([...depo.keys()]).toEqual(['baska']);
    });
});

describe('yardımcılar', () => {
    it('altı haneli kodu ayıklar', () => {
        expect(normalizeTotpCode(' 123 456 ')).toBe('123456');
        for (const kod of ['12345', '1234567', '12a456', '']) expect(normalizeTotpCode(kod), kod).toBeNull();
    });

    it('ağ hatasını ve bilinmeyen hatayı sunucu metnini göstermeden iletir', () => {
        expect(authErrorMessage({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toMatch(/Sunucuya ulaşılamadı/);
        expect(authErrorMessage(new TypeError('Failed to fetch'))).toMatch(/Sunucuya ulaşılamadı/);
        expect(authErrorMessage({ code: 'bilinmeyen', message: 'iç ayrıntı' })).toBe('İşlem tamamlanamadı. Yeniden deneyin.');
        expect(authErrorMessage(undefined)).toBe('İşlem tamamlanamadı. Yeniden deneyin.');
    });
});
