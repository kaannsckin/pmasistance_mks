import type { SupabaseClient } from '@supabase/supabase-js';
import { clearAgentPanelSession } from './connection';

/**
 * Ajan Paneli girişi (docs/AJAN_PANELI.md › Güvenlik): e-posta + parola, ardından TOTP. İlk girişte TOTP kaydı
 * zorunludur. Veri isteği (çalışma alanı kurulumu dahil) yalnız iki aşamalı doğrulanmış oturumla (aal2) gönderilir;
 * aal1 oturum yalnız doğrulama ekranını görür. Yalnız ayrı yüklenen Ajan Paneli alanından içe alınır.
 */

export type AgentPanelStage =
    | { kind: 'signedOut' }
    | { kind: 'enroll' }
    | { kind: 'verify'; factorId: string }
    | { kind: 'ready'; workspaceId: string; email: string };

export interface TotpEnrollment {
    factorId: string;
    /** Doğrulama uygulamasının okuyacağı QR (SVG veri adresi); beklenmeyen biçimde boş */
    qrCode: string;
    /** QR okutulamazsa elle girilecek anahtar */
    secret: string;
}

export type AgentPanelAuthClient = Pick<SupabaseClient, 'auth' | 'rpc'>;

/** Doğrulama uygulamasında görünen ad */
export const TOTP_ISSUER = 'PlanAsistan Ajan Paneli';

const MESSAGES: Record<string, string> = {
    invalid_credentials: 'E-posta ya da parola yanlış.',
    mfa_verification_failed: 'Kod doğrulanamadı. Uygulamadaki güncel kodu girin.',
    mfa_challenge_expired: 'Kodun süresi doldu. Uygulamadaki yeni kodu girin.',
    over_request_rate_limit: 'Çok fazla deneme yapıldı. Biraz bekleyip yeniden deneyin.',
    mfa_totp_enroll_not_enabled: 'Supabase projesinde TOTP kapalı: Authentication › Multi-Factor ayarından açın.',
    mfa_totp_verify_not_enabled: 'Supabase projesinde TOTP kapalı: Authentication › Multi-Factor ayarından açın.',
    email_not_confirmed: 'E-posta adresi doğrulanmamış. Kullanıcıyı Supabase panosunda doğrulayın.',
    user_banned: 'Bu kullanıcının girişi engellenmiş.',
    // PostgREST: şema kurulmamış
    PGRST202: 'Bu Supabase projesinde Ajan Paneli şeması kurulu değil. Kurulum belgesindeki migration adımını uygulayın.',
    '42883': 'Bu Supabase projesinde Ajan Paneli şeması kurulu değil. Kurulum belgesindeki migration adımını uygulayın.',
};

/** Supabase Auth ve PostgREST hatalarını Türkçe iletiye çevirir; ham sunucu metnini göstermez. */
export const authErrorMessage = (error: unknown): string => {
    const e = (error ?? {}) as { code?: unknown; name?: unknown; status?: unknown };
    if (typeof e.code === 'string' && MESSAGES[e.code]) return MESSAGES[e.code];
    if (e.name === 'AuthRetryableFetchError' || error instanceof TypeError) return 'Sunucuya ulaşılamadı. Ağ bağlantısını ve proje adresini denetleyin.';
    return 'İşlem tamamlanamadı. Yeniden deneyin.';
};

/** Boşlukları atar; altı haneli değilse `null`. */
export const normalizeTotpCode = (raw: string): string | null => {
    const code = raw.replace(/\s+/g, '');
    return /^\d{6}$/.test(code) ? code : null;
};

/** Oturumun hangi adımda olduğunu çözer. Çalışma alanı yalnız aal2'de istenir (ilk girişte kurulur). */
export const resolveStage = async (client: AgentPanelAuthClient): Promise<AgentPanelStage> => {
    const { data: { session } } = await client.auth.getSession();
    if (!session) return { kind: 'signedOut' };
    const { data: aal, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    if (aal.currentLevel === 'aal2') {
        const { data, error: rpcError } = await client.rpc('bootstrap_workspace');
        if (rpcError) throw rpcError;
        return { kind: 'ready', workspaceId: String(data), email: session.user.email ?? '' };
    }
    const factor = session.user.factors?.find(f => f.factor_type === 'totp' && f.status === 'verified');
    return factor ? { kind: 'verify', factorId: factor.id } : { kind: 'enroll' };
};

export const signIn = async (client: AgentPanelAuthClient, email: string, password: string): Promise<AgentPanelStage> => {
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    return resolveStage(client);
};

/** Yarım kalmış (doğrulanmamış) TOTP kayıtlarını siler ve yenisini açar. */
export const startEnrollment = async (client: AgentPanelAuthClient): Promise<TotpEnrollment> => {
    const { data: factors, error } = await client.auth.mfa.listFactors();
    if (error) throw error;
    for (const factor of factors.all) {
        if (factor.factor_type !== 'totp' || factor.status !== 'unverified') continue;
        const { error: unenrollError } = await client.auth.mfa.unenroll({ factorId: factor.id });
        if (unenrollError) throw unenrollError;
    }
    const { data, error: enrollError } = await client.auth.mfa.enroll({ factorType: 'totp', issuer: TOTP_ISSUER });
    if (enrollError) throw enrollError;
    // QR <img> ile gösterilir: yalnız SVG veri adresi kabul edilir
    const qrCode = data.totp.qr_code.startsWith('data:image/svg+xml') ? data.totp.qr_code : '';
    return { factorId: data.id, qrCode, secret: data.totp.secret };
};

export const verifyTotp = async (client: AgentPanelAuthClient, factorId: string, code: string): Promise<AgentPanelStage> => {
    const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) throw error;
    return resolveStage(client);
};

/**
 * Yalnız bu cihazdaki oturumu kapatır; diğer cihazlar açık kalır. Sunucuya ulaşılamazsa Supabase oturumu silmez:
 * yerel kayıt yine de silinir (çağıran istemciyi de sıfırlar, bkz. resetAgentPanelClient).
 */
export const signOut = async (client: AgentPanelAuthClient): Promise<void> => {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) clearAgentPanelSession();
};
