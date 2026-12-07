/**
 * Wrapped şarkı sesleri. Dosyalar depoya / pakete konmaz: yöneticinin buluta (Supabase Storage)
 * yüklediği dosyalardan (utils/cloudSounds.ts; web ve masaüstü) ve masaüstünde (exe) ayrıca
 * yanındaki `planasistan-sesler` klasöründen (server/local/sounds.ts) okunur. Klasördeki dosya
 * buluttakinden önce gelir. Hangi kişinin hangi şarkıyı, kaçıncı saniyeden ve ne kadar süre
 * dinleyeceğini yönetici belirler (Yönetici konsolu › Wrapped).
 *  - Atanmış şarkı: klasördeki dosya, klasörde yoksa buluttaki aynı adlı dosya
 *    (yöneticinin başlangıç ve süresiyle).
 *  - Atanmamış: `<şarkı kimliği>.mp3` (postman.mp3, ring.mp3 …), önce klasörde, sonra bulutta.
 * Dosya bulunamazsa `wrappedFun` içindeki kısa üretilen ton çalar.
 * Slaytta otomatik çalma ve video aynı yolu kullanır (`scheduleSong`).
 */
import { fetchCloudSound, findCloudSoundById } from './cloudSounds';
import { PATTERNS, SongSound, songDuration } from './wrappedFun';

export interface CustomSound {
    /** Şarkı kimliği (`yearSong().id`: postman, ring, custom:… ) */
    id: string;
    name: string;
    type: string;
    data: ArrayBuffer;
    /** Parçanın kaçıncı saniyesinden çalınacağı */
    start: number;
    /** Kaç saniye çalınacağı (yönetici; yoksa CLIP_SECONDS) */
    duration?: number;
}

/** Klasördeki parçadan varsayılan çalma süresi (sn): şarkı slaytından sonraki 3–4 slayt boyunca */
export const CLIP_SECONDS = 25;

const LOCAL_SOUNDS_PATH = '/api/local-sounds/';
/** exe (yerel sunucu) mu? Ses klasörü yalnız orada */
export const isLocalApp = (): boolean => typeof fetch !== 'undefined' && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const folderCache = new Map<string, Promise<Omit<CustomSound, 'id' | 'start' | 'duration'> | undefined>>();
/** Klasördeki ses: şarkı kimliği (postman → postman.mp3) ya da dosya adı */
const fromFolder = (idOrFile: string): Promise<Omit<CustomSound, 'id' | 'start' | 'duration'> | undefined> => {
    if (!isLocalApp()) return Promise.resolve(undefined);
    let p = folderCache.get(idOrFile);
    if (!p) {
        p = fetch(`${LOCAL_SOUNDS_PATH}${encodeURIComponent(idOrFile)}`, { cache: 'no-cache' }).then(async r => {
            const type = r.headers.get('content-type') || '';
            if (!r.ok || !type.startsWith('audio/')) return undefined;
            return { name: idOrFile, type, data: await r.arrayBuffer() };
        }).catch(() => undefined);
        folderCache.set(idOrFile, p);
        // bulunamadıysa sonradan klasöre konabilir: bir sonraki istekte yeniden denenir
        void p.then(c => { if (!c) folderCache.delete(idOrFile); });
    }
    return p;
};

/** Çalınacak şarkının bilgisi (YearSong'un ilgili alanları) */
export interface SongRef { id: string; file?: string; start?: number; duration?: number; managed?: boolean }

/** Buluttan şarkı sesi: atanmışsa aynı adlı dosya, değilse `<kimlik>.<uzantı>` */
const fromCloud = async (file: string | undefined, id: string) => {
    const name = file ?? (id.startsWith('custom:') ? undefined : await findCloudSoundById(id));
    return name ? fetchCloudSound(name) : undefined;
};

/** Şarkının sesi: atanmışsa yöneticinin dosyası, değilse `<kimlik>.mp3`; önce klasör (exe), sonra bulut; yoksa undefined (ton çalar) */
export const getSongSound = async (song: SongRef): Promise<CustomSound | undefined> => {
    const file = song.managed && song.file ? song.file : undefined;
    const hit = (await fromFolder(file || song.id)) ?? (await fromCloud(file, song.id));
    return hit && { ...hit, id: song.id, start: song.managed ? song.start || 0 : 0, ...(song.managed && song.duration ? { duration: song.duration } : {}) };
};

/** exe'nin ses klasöründeki dosyalar; exe dışında (web) undefined */
export const listFolderSounds = async (): Promise<{ folder: string; files: { name: string; size: number }[] } | undefined> => {
    if (!isLocalApp()) return undefined;
    try {
        const r = await fetch(LOCAL_SOUNDS_PATH, { cache: 'no-cache' });
        if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return undefined;
        return await r.json() as { folder: string; files: { name: string; size: number }[] };
    } catch { return undefined; }
};

// ---------------------------------------------------------------- çalma

type AudioCtor = typeof AudioContext;
export const audioContextCtor = (): AudioCtor | undefined =>
    typeof window !== 'undefined' ? (window.AudioContext || (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext) : undefined;

/**
 * Şarkıyı `ctx` üzerinde `at` anında `dest` düğümüne çalar; çalma süresini (sn) döner.
 * Klasördeki ses varsa onu (başlangıç saniyesinden, yöneticinin süresi kadar — en çok `maxSeconds`,
 * sonu yumuşak kısılarak), yoksa üretilen tonu kullanır.
 */
export const scheduleSong = async (ctx: BaseAudioContext, dest: AudioNode, sound: SongSound, custom: CustomSound | undefined, at: number, maxSeconds = CLIP_SECONDS): Promise<number> => {
    if (custom) {
        const buf = await ctx.decodeAudioData(custom.data.slice(0));
        const offset = Math.min(custom.start, Math.max(0, buf.duration - 1));
        const dur = Math.min(maxSeconds, custom.duration || CLIP_SECONDS, buf.duration - offset);
        const src = ctx.createBufferSource();
        const g = ctx.createGain();
        src.buffer = buf;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.9, at + 0.3);
        g.gain.setValueAtTime(0.9, at + Math.max(0.3, dur - 1.2));
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        src.connect(g).connect(dest);
        src.start(at, offset, dur);
        return dur;
    }
    for (const [freq, start, dur, type = 'sine', gain = 0.2] of PATTERNS[sound]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, at + start);
        g.gain.setValueAtTime(0.0001, at + start);
        g.gain.exponentialRampToValueAtTime(gain, at + start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + start + dur);
        osc.connect(g).connect(dest);
        osc.start(at + start);
        osc.stop(at + start + dur + 0.05);
    }
    return songDuration(sound);
};

/** Çalan şarkı: kendi bağlamı (own) ya da kayıt için verilen ortak bağlam üzerinde bir çıkış düğümü */
let playing: { ctx: AudioContext; out: GainNode; own: boolean } | undefined;
let token = 0;
/** Sunum videosu kaydedilirken şarkı bu bağlamda çalar ve `node`'a (kayıt) da gider */
let tap: { ctx: AudioContext; node: AudioNode } | undefined;
export const setSongTap = (t: { ctx: AudioContext; node: AudioNode } | undefined): void => { tap = t; };

/** Şarkıyı çalar (şarkı slaytı açılınca); önceki çalanı durdurur. Çalma süresini (sn) döner, çalamazsa 0. */
export const playSong = async (song: SongRef & { sound: SongSound }): Promise<number> => {
    const Ctx = audioContextCtor();
    if (!Ctx && !tap) return 0;
    stopSong();
    const mine = ++token;
    try {
        const sound = await getSongSound(song);
        if (mine !== token) return 0; // bu arada slayt değişti
        const own = !tap;
        const ctx = tap ? tap.ctx : new Ctx!();
        const out = ctx.createGain();
        out.connect(ctx.destination);
        if (tap) out.connect(tap.node);
        const me = { ctx, out, own };
        playing = me;
        if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
        const dur = await scheduleSong(ctx, out, song.sound, sound, ctx.currentTime + 0.05);
        setTimeout(() => { if (playing === me) stopSong(); else release(me); }, (dur + 0.6) * 1000);
        return dur;
    } catch {
        return 0;
    }
};

const release = (p: { ctx: AudioContext; out: GainNode; own: boolean }) => {
    try { p.out.disconnect(); } catch { /* zaten ayrık */ }
    if (p.own) void p.ctx.close().catch(() => undefined);
};

export const stopSong = (): void => {
    token++;
    if (playing) { release(playing); playing = undefined; }
};
