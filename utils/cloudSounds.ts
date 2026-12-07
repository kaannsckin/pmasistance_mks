import type { SupabaseClient } from '@supabase/supabase-js';
import { getClient, loadCloudConfig } from './cloudSync';

/**
 * Wrapped şarkı sesleri bulutta: Supabase Storage'daki gizli `wrapped-sounds`
 * bucket'ı (bkz. supabase/schema.sql). Yönetici dosyayı Yönetici konsolu › Wrapped
 * ekranından (web ya da masaüstü) yükler; çalışma alanının her üyesi oturumuyla
 * indirip dinler. Masaüstünde (exe) ses önce `planasistan-sesler` klasöründe aranır,
 * yoksa buradan gelir (utils/wrappedSounds.ts).
 *
 * Nesne yolu `<çalışma alanı>/<dosya adının base64url hâli>`: Storage anahtarları
 * Türkçe harf ve bazı işaretleri kabul etmez; ad böylece olduğu gibi geri okunur.
 * Şarkı listesinde dosya yine adıyla (ör. "Hande Çalık - Postacı.mp3") tutulur.
 */

export const SOUND_BUCKET = 'wrapped-sounds';
/** Bucket'ın dosya sınırıyla aynı (schema.sql: 25 MB) */
export const MAX_CLOUD_SOUND_BYTES = 25 * 1024 * 1024;

/** Uzantıya göre içerik türü (bucket yalnız bunları kabul eder) */
export const SOUND_MIME: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', webm: 'audio/webm' };
export const soundMime = (name: string): string | undefined => SOUND_MIME[(/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase()];

const toBase64Url = (s: string): string => {
    let bin = '';
    for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (s: string): string | undefined => {
    if (!/^[A-Za-z0-9_-]+$/.test(s)) return undefined;
    try {
        const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
        return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
    } catch { return undefined; }
};

/** Dosya adının bucket içindeki yolu */
export const soundObjectPath = (workspaceId: string, fileName: string): string => `${workspaceId}/${toBase64Url(fileName)}`;
/** Bucket'taki nesne adından (klasör ön eki olmadan) dosya adı; bizim yazmadığımız nesnede undefined */
export const soundFileNameOf = (objectName: string): string | undefined => {
    const name = fromBase64Url(objectName);
    return name && soundMime(name) ? name : undefined;
};

interface SoundCloud { client: SupabaseClient; workspaceId: string }

/** Bulut bağlı ve oturum açıksa istemci ve çalışma alanı */
const resolveSoundCloud = async (): Promise<SoundCloud | null> => {
    const config = loadCloudConfig();
    const client = getClient();
    if (!config?.workspaceId || !client) return null;
    try {
        const { data } = await client.auth.getSession();
        return data.session ? { client, workspaceId: config.workspaceId } : null;
    } catch { return null; }
};

/** Buluttaki seslere erişilebiliyor mu (bulut çalışma alanı bağlı ve oturum açık) */
export const cloudSoundsReachable = async (): Promise<boolean> => !!(await resolveSoundCloud());

const BUCKET_MISSING = "Supabase'de ses deposu (wrapped-sounds) yok. supabase/schema.sql dosyasını SQL Editor'da yeniden çalıştırın.";
const cloudSoundError = (e: { message?: string; statusCode?: string | number } | null | undefined): string => {
    const msg = e?.message || 'Bilinmeyen hata';
    if (/bucket not found/i.test(msg)) return BUCKET_MISSING;
    if (/row-level security|unauthorized|403/i.test(msg) || String(e?.statusCode) === '403') return 'Ses yükleme ve silme yetkiniz yok: tüm projelere erişen bir bulut üyeliği gerekir.';
    if (/exceeded the maximum allowed size|payload too large|413/i.test(msg)) return `Dosya çok büyük (en çok ${MAX_CLOUD_SOUND_BYTES / 1024 / 1024} MB).`;
    if (/mime type/i.test(msg)) return 'Bu ses türü kabul edilmiyor (mp3, m4a, aac, ogg, wav, webm).';
    return msg;
};

export type CloudSoundList = { files: { name: string; size: number }[] } | { error: string } | undefined;

/** Bulutta yüklü sesler; bulut bağlı değilse undefined */
export const listCloudSounds = async (): Promise<CloudSoundList> => {
    const c = await resolveSoundCloud();
    if (!c) return undefined;
    const files: { name: string; size: number }[] = [];
    const PAGE = 1000;
    for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await c.client.storage.from(SOUND_BUCKET).list(c.workspaceId, { limit: PAGE, offset });
        if (error) return { error: cloudSoundError(error) };
        for (const o of data || []) {
            const name = soundFileNameOf(o.name);
            if (name) files.push({ name, size: Number(o.metadata?.size) || 0 });
        }
        if (!data || data.length < PAGE) break;
    }
    return { files: files.sort((a, b) => a.name.localeCompare(b.name, 'tr')) };
};

/** Sesi buluta yükler (aynı adlı dosyanın yerine geçer); hata metni ya da null */
export const uploadCloudSound = async (file: File, fileName = file.name): Promise<string | null> => {
    const type = soundMime(fileName);
    if (!type) return 'Yalnız mp3, m4a, aac, ogg, wav ve webm dosyaları yüklenebilir.';
    if (file.size > MAX_CLOUD_SOUND_BYTES) return `${fileName} çok büyük (en çok ${MAX_CLOUD_SOUND_BYTES / 1024 / 1024} MB).`;
    const c = await resolveSoundCloud();
    if (!c) return 'Yüklemek için bulut çalışma alanına bağlanıp oturum açın.';
    const { error } = await c.client.storage.from(SOUND_BUCKET).upload(soundObjectPath(c.workspaceId, fileName), file, { contentType: type, upsert: true, cacheControl: '3600' });
    if (error) return cloudSoundError(error);
    forgetCloudSound(fileName);
    return null;
};

/** Buluttaki sesi siler; hata metni ya da null */
export const deleteCloudSound = async (fileName: string): Promise<string | null> => {
    const c = await resolveSoundCloud();
    if (!c) return 'Silmek için bulut çalışma alanına bağlanıp oturum açın.';
    const { data, error } = await c.client.storage.from(SOUND_BUCKET).remove([soundObjectPath(c.workspaceId, fileName)]);
    if (error) return cloudSoundError(error);
    // RLS izin vermezse Storage hata döndürmez, yalnız hiçbir şey silmez
    if (!data?.length) return 'Ses silinemedi: dosya yok ya da silme yetkiniz yok.';
    forgetCloudSound(fileName);
    return null;
};

const downloads = new Map<string, Promise<{ name: string; type: string; data: ArrayBuffer } | undefined>>();
let listing: Promise<CloudSoundList> | undefined;
const forgetCloudSound = (fileName: string) => { downloads.delete(fileName); listing = undefined; };

/** Buluttaki sesi indirir (oturum boyunca önbellekte); yoksa ya da bulut bağlı değilse undefined */
export const fetchCloudSound = (fileName: string): Promise<{ name: string; type: string; data: ArrayBuffer } | undefined> => {
    const type = soundMime(fileName);
    if (!type) return Promise.resolve(undefined);
    let p = downloads.get(fileName);
    if (!p) {
        p = resolveSoundCloud().then(async c => {
            if (!c) return undefined;
            const { data, error } = await c.client.storage.from(SOUND_BUCKET).download(soundObjectPath(c.workspaceId, fileName));
            return error || !data ? undefined : { name: fileName, type, data: await data.arrayBuffer() };
        }).catch(() => undefined);
        downloads.set(fileName, p);
        // bulunamadıysa sonradan yüklenebilir: bir sonraki istekte yeniden denenir
        void p.then(hit => { if (!hit && downloads.get(fileName) === p) downloads.delete(fileName); });
    }
    return p;
};

/**
 * Şarkı kimliğine (postman, ring …) karşılık gelen buluttaki dosyanın adı (`postman.mp3`, `Ring.m4a` …).
 * Liste oturum boyunca bir kez okunur; bulunamazsa sonraki istekte yeniden okunur.
 */
export const findCloudSoundById = async (id: string): Promise<string | undefined> => {
    if (!/^[a-z0-9_-]+$/i.test(id)) return undefined;
    const p = listing ??= listCloudSounds().catch(() => undefined);
    const list = await p;
    const name = list && 'files' in list ? list.files.find(f => f.name.slice(0, f.name.lastIndexOf('.')).toLowerCase() === id.toLowerCase())?.name : undefined;
    if (!name && listing === p) listing = undefined;
    return name;
};
