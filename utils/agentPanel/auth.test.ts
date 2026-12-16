import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    authErrorMessage, normalizeTotpCode, resolveStage, signIn, signOut, startEnrollment, TOTP_ISSUER, verifyTotp,
    type AgentPanelAuthClient,
} from './auth';
import { AGENT_PANEL_AUTH_STORAGE_KEY } from './connection';

type Factor = { id: string; factor_type: string; status: 'verified' | 'unverified' };
const totp = (id: string, status: Factor['status'] = 'verified'): Factor => ({ id, factor_type: 'totp', status });

/** Sahte istemci: yalnız auth.ts'nin kullandığı uçlar; her çağrı kaydedilir. */
const sahte = (o: { oturum?: boolean; aal?: 'aal1' | 'aal2'; faktorler?: Factor[]; hata?: Record<string, unknown> } = {}) => {
    const sonuc = (ad: string, data: unknown) => async () => ({ data: o.hata?.[ad] ? null : data, error: o.hata?.[ad] ?? null });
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
    return { client: { auth, rpc } as unknown as AgentPanelAuthClient, auth, rpc };
};

afterEach(() => { vi.unstubAllGlobals(); });

describe('resolveStage', () => {
    it('oturum yoksa giriş; başka istek yok', async () => {
        const s = sahte({ oturum: false });
        expect(await resolveStage(s.client)).toEqual({ kind: 'signedOut' });
        expect(s.auth.mfa.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
        expect(s.rpc).not.toHaveBeenCalled();
    });

    it('aal1 ve doğrulanmış TOTP yoksa kayıt; veri isteği yok', async () => {
        const s = sahte({ faktorler: [totp('yarim', 'unverified'), { id: 'tel', factor_type: 'phone', status: 'verified' }] });
        expect(await resolveStage(s.client)).toEqual({ kind: 'enroll' });
        expect(s.rpc).not.toHaveBeenCalled();
    });

    it('aal1 ve doğrulanmış TOTP varsa yalnız doğrulama; veri isteği yok', async () => {
        const s = sahte({ faktorler: [totp('yarim', 'unverified'), totp('f1')] });
        expect(await resolveStage(s.client)).toEqual({ kind: 'verify', factorId: 'f1' });
        expect(s.rpc).not.toHaveBeenCalled();
    });

    it('aal2 ise çalışma alanı kurulur ya da bulunur', async () => {
        const s = sahte({ aal: 'aal2', faktorler: [totp('f1')] });
        expect(await resolveStage(s.client)).toEqual({ kind: 'ready', workspaceId: 'ws-1', email: 'kisi@example.org' });
        expect(s.rpc).toHaveBeenCalledTimes(1);
        expect(s.rpc).toHaveBeenCalledWith('bootstrap_workspace');
    });

    it('şema kurulu değilse anlaşılır hata', async () => {
        const s = sahte({ aal: 'aal2', hata: { rpc: { code: 'PGRST202', message: 'Could not find the function' } } });
        const hata = await resolveStage(s.client).catch(e => e);
        expect(authErrorMessage(hata)).toMatch(/şeması kurulu değil/);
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
