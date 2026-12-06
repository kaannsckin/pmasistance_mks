/**
 * Yöneticinin Wrapped şarkıları: şarkı listesi ve kişi atamaları (Yönetici konsolu › Wrapped şarkıları).
 * Ses dosyaları uygulamada değil exe'nin yanındaki `planasistan-sesler` klasöründedir;
 * burada yalnız şarkının adı ve dosya adı tutulur.
 */
import type { WrappedSongDef, WrappedSongsConfig } from '../types';
import type { WrappedSummary } from './wrapped';
import { YearSong, yearSong } from './wrappedFun';

/**
 * Eski "kaç saniye çalsın" ayarının sınırları: kayıtlı ayarlar temizlenirken korunur, ama şarkı
 * artık sunumun sonuna dek çalar (ModernWrapped, wrappedPresentationVideo). SONG_SECONDS:
 * yönetici ekranındaki "Dinle" önizlemesinin süresi.
 */
export const SONG_SECONDS = 25, MIN_SONG_SECONDS = 3, MAX_SONG_SECONDS = 60;

export const EMPTY_WRAPPED_SONGS: WrappedSongsConfig = { songs: [], assignments: {} };

const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|wav|webm)$/i;
/** Klasördeki düz dosya adı mı (yol / alt klasör yok, ses uzantısı) */
export const validSoundFileName = (name: string): boolean =>
    !!name && name.length <= 160 && !/[\\/:*?"<>|\u0000-\u001f]/.test(name) && !name.startsWith('.') && AUDIO_EXT.test(name);

/** Dosya adından şarkı adı önerisi: "Hande Çalık - Bak Postacı Geliyor.mp3" → başlık + sanatçı */
export const songFromFileName = (file: string): Pick<WrappedSongDef, 'title' | 'artist'> => {
    const base = file.replace(AUDIO_EXT, '').replace(/[_]+/g, ' ').trim();
    const m = /^(.+?)\s+-\s+(.+)$/.exec(base);
    return m ? { artist: m[1].trim(), title: m[2].trim() } : { title: base };
};

const newId = () => `song-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Ayarı temizler: geçersiz dosya adlı şarkılar ve olmayan şarkıya atamalar düşer; boş başlık dosya adından */
export const cleanWrappedSongs = (cfg: Partial<WrappedSongsConfig> | undefined): WrappedSongsConfig => {
    const seen = new Set<string>();
    const songs = (cfg?.songs || [])
        .filter(s => s && validSoundFileName(s.file))
        .map(s => ({
            id: s.id && !seen.has(s.id) ? s.id : newId(),
            title: (s.title?.trim() || songFromFileName(s.file).title).slice(0, 80),
            ...(s.artist?.trim() ? { artist: s.artist.trim().slice(0, 80) } : {}),
            file: s.file,
            ...(s.start && s.start > 0 ? { start: Math.min(3600, Math.round(s.start)) } : {}),
            ...(s.duration && s.duration > 0 && Math.round(s.duration) !== SONG_SECONDS ? { duration: Math.min(MAX_SONG_SECONDS, Math.max(MIN_SONG_SECONDS, Math.round(s.duration))) } : {}),
            ...(s.emoji?.trim() ? { emoji: s.emoji.trim().slice(0, 4) } : {}),
            ...(s.line?.trim() ? { line: s.line.trim().slice(0, 120) } : {}),
        }))
        .filter(s => (seen.has(s.id) ? false : (seen.add(s.id), true)));
    const ids = new Set(songs.map(s => s.id));
    const assignments = Object.fromEntries(Object.entries(cfg?.assignments || {}).filter(([person, song]) => person && ids.has(song)));
    return { songs, assignments };
};

export const addSong = (cfg: WrappedSongsConfig, def: Omit<WrappedSongDef, 'id'>): WrappedSongsConfig =>
    (validSoundFileName(def.file) ? { ...cfg, songs: [...cfg.songs, { ...def, id: newId() }] } : cfg);

/** Taslakta alan değiştirir (yazarken temizlenmez; kaydederken `cleanWrappedSongs`) */
export const updateSong = (cfg: WrappedSongsConfig, id: string, patch: Partial<Omit<WrappedSongDef, 'id'>>): WrappedSongsConfig =>
    ({ ...cfg, songs: cfg.songs.map(s => (s.id === id ? { ...s, ...patch } : s)) });

export const removeSong = (cfg: WrappedSongsConfig, id: string): WrappedSongsConfig => {
    const assignments = Object.fromEntries(Object.entries(cfg.assignments).filter(([, v]) => v !== id));
    return { songs: cfg.songs.filter(s => s.id !== id), assignments };
};

/** Kişiye şarkı ata; `songId` boşsa atama kalkar (şarkı işin karakterine göre seçilir) */
export const assignSong = (cfg: WrappedSongsConfig, personId: string, songId?: string): WrappedSongsConfig => {
    const assignments = { ...cfg.assignments };
    if (songId && cfg.songs.some(s => s.id === songId)) assignments[personId] = songId; else delete assignments[personId];
    return { ...cfg, assignments };
};

export const assignedSongOf = (cfg: WrappedSongsConfig | undefined, personId: string | undefined): WrappedSongDef | undefined => {
    if (!cfg || !personId) return undefined;
    const id = cfg.assignments[personId];
    return id ? cfg.songs.find(s => s.id === id) : undefined;
};

/**
 * Kişinin yılının şarkısı: yönetici atadıysa o şarkı (ses klasördeki dosyadan),
 * yoksa işin karakterine göre seçilen şarkı.
 */
export const songForPerson = (s: WrappedSummary, cfg: WrappedSongsConfig | undefined, personId: string | undefined): YearSong => {
    const def = assignedSongOf(cfg, personId);
    const auto = yearSong(s);
    if (!def) return auto;
    return {
        id: `custom:${def.id}`,
        title: def.title,
        artist: def.artist || 'Yöneticinin seçimi',
        emoji: def.emoji || '🎵',
        plays: s.entries,
        line: def.line || 'Bu yıl kulaklarından hiç çıkmadı.',
        // dosya bulunamazsa otomatik şarkının tonu çalar
        sound: auto.sound,
        file: def.file,
        start: def.start || 0,
        duration: def.duration || SONG_SECONDS,
        managed: true,
    };
};
