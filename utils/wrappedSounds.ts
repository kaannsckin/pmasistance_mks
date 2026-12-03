/**
 * Wrapped şarkıları için kullanıcının kendi ses dosyaları.
 *
 * Dosyalar depoya / pakete konmaz. İki kaynak var:
 *  - tarayıcı: kullanıcı uygulamadan yükler, IndexedDB'de (yalnız o tarayıcıda, o adreste) saklanır;
 *  - klasör (yalnız exe): exe'nin yanındaki `planasistan-sesler/<id>.mp3` (server/local/sounds.ts).
 * Tarayıcıdaki ses klasördekinin önüne geçer; ikisi de yoksa `wrappedFun` içindeki üretilen ton çalar.
 * Hem "Çal" düğmesi hem video dışa aktarımı aynı yolu kullanır (`scheduleSong`).
 */
import { PATTERNS, SongSound, songDuration } from './wrappedFun';

export interface CustomSound {
    /** Şarkı kimliği (`yearSong().id`: postman, ring …) */
    id: string;
    name: string;
    type: string;
    data: ArrayBuffer;
    /** Parçanın kaçıncı saniyesinden çalınacağı */
    start: number;
    updatedAt: string;
    /** Nereden geldi: uygulamadan yüklenen ya da exe'nin ses klasörü */
    source?: 'browser' | 'folder';
}

/** Yüklenen parçadan çalınacak en uzun süre (sn) */
export const CLIP_SECONDS = 12;

const DB = 'planasistan-wrapped';
const STORE = 'sounds';

const openDb = (): Promise<IDBDatabase> => new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('Tarayıcı yerel depolamaya izin vermiyor.')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
});

const tx = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await openDb();
    try {
        return await new Promise<T>((res, rej) => {
            const r = fn(db.transaction(STORE, mode).objectStore(STORE));
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
        });
    } finally { db.close(); }
};

const fromBrowser = async (id: string): Promise<CustomSound | undefined> => {
    try { return await tx<CustomSound | undefined>('readonly', s => s.get(id)); } catch { return undefined; }
};

// ---- exe'nin ses klasörü
const LOCAL_SOUNDS_PATH = '/api/local-sounds/';
const startKey = (id: string) => `planasistan:wrapped-sound-start:${id}`;
const folderStart = (id: string): number => { try { return Math.max(0, Number(localStorage.getItem(startKey(id))) || 0); } catch { return 0; } };
const isLocalApp = () => typeof fetch !== 'undefined' && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const folderCache = new Map<string, Promise<CustomSound | undefined>>();
/** Klasördeki ses: şarkı kimliği (postman → postman.mp3) ya da dosya adı */
const fromFolder = (idOrFile: string, id = idOrFile, start?: number): Promise<CustomSound | undefined> => {
    if (!isLocalApp()) return Promise.resolve(undefined);
    let p = folderCache.get(idOrFile);
    if (!p) {
        p = fetch(`${LOCAL_SOUNDS_PATH}${encodeURIComponent(idOrFile)}`, { cache: 'no-cache' }).then(async r => {
            const type = r.headers.get('content-type') || '';
            if (!r.ok || !type.startsWith('audio/')) return undefined;
            return { id, name: `planasistan-sesler/${idOrFile}`, type, data: await r.arrayBuffer(), start: 0, updatedAt: '', source: 'folder' as const };
        }).catch(() => undefined);
        folderCache.set(idOrFile, p);
        // bulunamadıysa sonradan klasöre konabilir: bir sonraki istekte yeniden denenir
        void p.then(c => { if (!c) folderCache.delete(idOrFile); });
    }
    return p.then(c => c && { ...c, id, start: start ?? folderStart(id) });
};

/** Çalınacak şarkının bilgisi (YearSong'un ilgili alanları) */
export interface SongRef { id: string; file?: string; start?: number; managed?: boolean }

/**
 * Şarkının sesi.
 *  - Yöneticinin atadığı şarkı: klasördeki dosya (yöneticinin başlangıcıyla); yoksa tarayıcıda yüklenen.
 *  - Diğerleri: tarayıcıda yüklenen; yoksa klasördeki `<kimlik>.mp3`.
 */
export const getSongSound = async (song: SongRef): Promise<CustomSound | undefined> => {
    if (song.managed && song.file) {
        const folder = await fromFolder(song.file, song.id, song.start || 0);
        if (folder) return folder;
    }
    const own = await fromBrowser(song.id);
    if (own) return { ...own, source: 'browser' };
    return song.managed ? undefined : fromFolder(song.id);
};

/** Şarkı kimliğine göre ses (otomatik şarkılar için kısayol) */
export const getCustomSound = (id: string): Promise<CustomSound | undefined> => getSongSound({ id });

/** exe'nin ses klasöründeki dosyalar; exe dışında (web) undefined */
export const listFolderSounds = async (): Promise<{ folder: string; files: { name: string; size: number }[] } | undefined> => {
    if (!isLocalApp()) return undefined;
    try {
        const r = await fetch(LOCAL_SOUNDS_PATH, { cache: 'no-cache' });
        if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return undefined;
        return await r.json() as { folder: string; files: { name: string; size: number }[] };
    } catch { return undefined; }
};

export const saveCustomSound = async (id: string, file: File, start = 0): Promise<CustomSound> => {
    if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|aac|ogg|oga|wav|webm)$/i.test(file.name)) throw new Error('Ses dosyası seçin (mp3, m4a, ogg, wav).');
    if (file.size > 20 * 1024 * 1024) throw new Error('Dosya 20 MB\'tan büyük olamaz.');
    const rec: CustomSound = { id, name: file.name, type: file.type || 'audio/mpeg', data: await file.arrayBuffer(), start: Math.max(0, start), updatedAt: new Date().toISOString(), source: 'browser' };
    await tx('readwrite', s => s.put(rec));
    return rec;
};

export const setCustomSoundStart = async (id: string, start: number): Promise<void> => {
    const rec = await fromBrowser(id);
    if (rec) { await tx('readwrite', s => s.put({ ...rec, start: Math.max(0, start) })); return; }
    try { localStorage.setItem(startKey(id), String(Math.max(0, start))); } catch { /* yerel depolama kapalı */ }
};

export const removeCustomSound = async (id: string): Promise<void> => { await tx('readwrite', s => s.delete(id)); };

// ---------------------------------------------------------------- çalma

type AudioCtor = typeof AudioContext;
export const audioContextCtor = (): AudioCtor | undefined =>
    typeof window !== 'undefined' ? (window.AudioContext || (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext) : undefined;

/**
 * Şarkıyı `ctx` üzerinde `at` anında `dest` düğümüne çalar; çalma süresini (sn) döner.
 * Yüklenmiş ses varsa onu (başlangıç saniyesinden, en çok CLIP_SECONDS, sonu yumuşak kısılarak),
 * yoksa üretilen tonu kullanır.
 */
export const scheduleSong = async (ctx: BaseAudioContext, dest: AudioNode, sound: SongSound, custom: CustomSound | undefined, at: number, maxSeconds = CLIP_SECONDS): Promise<number> => {
    if (custom) {
        const buf = await ctx.decodeAudioData(custom.data.slice(0));
        const offset = Math.min(custom.start, Math.max(0, buf.duration - 1));
        const dur = Math.min(maxSeconds, buf.duration - offset);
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

let playing: AudioContext | undefined;

/** "Çal" düğmesi: şarkının sesi (atanmış dosya / yüklenmiş ses) ya da üretilen ton. Tekrar basılırsa öncekini durdurur. */
export const playSong = async (song: SongRef & { sound: SongSound }): Promise<boolean> => {
    const Ctx = audioContextCtor();
    if (!Ctx) return false;
    if (playing) { void playing.close().catch(() => undefined); playing = undefined; }
    try {
        const ctx = new Ctx();
        playing = ctx;
        const dur = await scheduleSong(ctx, ctx.destination, song.sound, await getSongSound(song), ctx.currentTime + 0.05);
        setTimeout(() => { if (playing === ctx) playing = undefined; void ctx.close().catch(() => undefined); }, (dur + 0.6) * 1000);
        return true;
    } catch {
        return false;
    }
};

export const stopSong = (): void => { if (playing) { void playing.close().catch(() => undefined); playing = undefined; } };
