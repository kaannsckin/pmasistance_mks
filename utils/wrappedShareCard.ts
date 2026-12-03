/**
 * Wrapped paylaşım videosu: 1080×1920 (hikâye boyutu), ~12 sn, sesli.
 * Kart Canvas 2D ile çizilir (`drawShareFrame`), bölümler sırayla belirir; MediaRecorder ile
 * canvas görüntüsü + şarkı sesi (yüklenmiş dosya ya da üretilen ton) tek dosyaya kaydedilir.
 * İçerik `shareCardContent` ile hazırlanır (testlenebilir). Ek kütüphane yok.
 */
import { MONTHS_TR, WrappedSummary } from './wrapped';
import { SongSound, taskJokes, YearSong, yearSong } from './wrappedFun';
import { audioContextCtor, CustomSound, scheduleSong } from './wrappedSounds';

export interface ShareTheme { bg: string; ink: string; c: string; s1: string; s2: string }
/** styles/modern.css .wr-theme-N ile aynı renkler */
export const SHARE_THEMES: ShareTheme[] = [
    { bg: '#7B2FF7', ink: '#FFFFFF', c: '#FFE14D', s1: '#FF4FD8', s2: '#3CF06E' },
    { bg: '#1636E0', ink: '#FFFFFF', c: '#C6FF3D', s1: '#FF6BD6', s2: '#00E0FF' },
    { bg: '#FF5A1F', ink: '#1A0700', c: '#2B0A7A', s1: '#FFD23F', s2: '#FF2E93' },
    { bg: '#C6FF3D', ink: '#0B1A00', c: '#6A00F4', s1: '#00C2A8', s2: '#FF4F9A' },
    { bg: '#FF2E93', ink: '#1F0013', c: '#2B0057', s1: '#FFF04D', s2: '#7B2FF7' },
    { bg: '#00C2A8', ink: '#021B17', c: '#3A0CA3', s1: '#FFE14D', s2: '#FF5A1F' },
    { bg: '#FFE14D', ink: '#1A1400', c: '#E0115F', s1: '#1636E0', s2: '#FF8A3D' },
    { bg: '#E3122C', ink: '#FFFFFF', c: '#FFD23F', s1: '#FF8AC8', s2: '#2B0A7A' },
    { bg: '#121212', ink: '#FFFFFF', c: '#3CF06E', s1: '#7B2FF7', s2: '#FF2E93' },
];

const num = (n: number) => Math.round(n).toLocaleString('tr-TR');

export interface ShareCardContent {
    kicker: string;
    name: string;
    hours: string;
    /** Sayaç animasyonu için saat */
    hoursValue: number;
    persona: string;
    stats: [string, string][];
    top: string[];
    song: string;
    joke: string;
    footer: string;
}

export const shareCardContent = (s: WrappedSummary, name: string, song: YearSong = yearSong(s)): ShareCardContent => {
    return {
        kicker: `${s.year} WRAPPED`,
        name,
        hours: num(s.totalHours),
        hoursValue: Math.round(s.totalHours),
        persona: `${s.persona.emoji} ${s.persona.title}`,
        stats: [
            ['Görev', num(s.distinctIssues)],
            ['Gün', num(s.activeDays)],
            ['En uzun seri', `${num(s.longestStreak.days)} gün`],
            ['En yoğun ay', MONTHS_TR[s.peakMonth]],
        ],
        top: s.topIssues.slice(0, 3).map((i, k) => `${k + 1}. ${i.key} · ${i.title}`),
        song: `${song.emoji} ${song.title} — ${song.artist}`,
        joke: taskJokes(s)[0],
        footer: 'PlanAsistan Wrapped',
    };
};

/** Satırı genişliğe göre kırp (…) */
const fit = (ctx: CanvasRenderingContext2D, text: string, max: number) => {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
};
/** Metni satırlara böl (en çok `lines` satır) */
const wrap = (ctx: CanvasRenderingContext2D, text: string, max: number, lines: number) => {
    const words = text.split(/\s+/);
    const out: string[] = [];
    let cur = '';
    for (const w of words) {
        const next = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(next).width > max && cur) { out.push(cur); cur = w; } else cur = next;
    }
    if (cur) out.push(cur);
    return out.length > lines ? [...out.slice(0, lines - 1), fit(ctx, out.slice(lines - 1).join(' '), max)] : out;
};

export const SHARE_W = 1080, SHARE_H = 1920;
/** Video süresi (sn); son karede kart tam hâliyle durur */
export const VIDEO_SECONDS = 12;
/** Bölümlerin belirdiği anlar (sn) */
export const REVEAL = { kicker: 0.2, hours: 0.4, hoursEnd: 2.0, unit: 0.8, persona: 2.2, stats: 3.4, top: 5.2, song: 7.4, joke: 8.8, footer: 9.5 } as const;

const ease = (p: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);

/**
 * Kartın `t` anındaki karesi. `t` verilmezse (ya da sona ulaşmışsa) kart tam hâliyle çizilir.
 */
export const drawShareFrame = (ctx: CanvasRenderingContext2D, content: ShareCardContent, theme: ShareTheme, t = Infinity): void => {
    const F = (w: number, px: number) => `${w} ${px}px "Plus Jakarta Sans Variable", "Inter Variable", system-ui, sans-serif`;
    /** `at` anında aşağıdan kayarak belirir */
    const show = (at: number, fn: () => void) => {
        const p = ease((t - at) / 0.45);
        if (p <= 0) return;
        ctx.save(); ctx.globalAlpha *= p; ctx.translate(0, (1 - p) * 40); fn(); ctx.restore();
    };
    ctx.save();
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
    // zemin ve poster şekilleri
    ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, SHARE_W, SHARE_H);
    const grow = ease(t / 0.8), drift = Number.isFinite(t) ? Math.sin(t * 0.8) * 14 : 0;
    ctx.fillStyle = theme.c; ctx.beginPath(); ctx.arc(SHARE_W - 120 + drift, 260, 340 * grow, 0, Math.PI * 2); ctx.fill();
    // alt şekiller metnin altında kalır (yazıyla çakışmaz)
    ctx.strokeStyle = theme.s1; ctx.lineWidth = 70; ctx.beginPath(); ctx.arc(SHARE_W - 110, SHARE_H + 30, 230, Math.PI, Math.PI + Math.PI * ease((t - 0.3) / 1.2)); ctx.stroke();
    ctx.fillStyle = theme.s2;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) {
        if (t < 0.5 + (i + j) * 0.05) continue;
        ctx.beginPath(); ctx.arc(90 + i * 36, 1700 + j * 36 + drift / 3, 6, 0, Math.PI * 2); ctx.fill();
    }
    const X = 84, W = SHARE_W - X * 2;
    ctx.fillStyle = theme.ink;
    let y = 190;
    ctx.font = F(800, 34);
    show(REVEAL.kicker, () => ctx.fillText(`${content.kicker} · ${content.name.toLocaleUpperCase('tr-TR')}`.slice(0, 60), X, y));
    y += 230;
    const counting = t < REVEAL.hoursEnd ? Math.round(content.hoursValue * ease((t - REVEAL.hours) / (REVEAL.hoursEnd - REVEAL.hours))).toLocaleString('tr-TR') : content.hours;
    { const yy = y; show(REVEAL.hours, () => { ctx.font = F(900, 230); ctx.fillText(counting, X - 6, yy); }); }
    y += 70;
    { const yy = y; show(REVEAL.unit, () => { ctx.font = F(800, 52); ctx.fillText('saat', X, yy); }); }
    y += 110; ctx.font = F(900, 76);
    for (const line of wrap(ctx, content.persona, W, 2)) { const yy = y; show(REVEAL.persona, () => { ctx.font = F(900, 76); ctx.fillText(line, X, yy); }); y += 86; }
    // istatistik hapları
    y += 20;
    const pillW = (W - 24) / 2;
    content.stats.forEach(([label, value], i) => {
        const px = X + (i % 2) * (pillW + 24), py = y + Math.floor(i / 2) * 150;
        show(REVEAL.stats + i * 0.3, () => {
            ctx.fillStyle = theme.ink; ctx.beginPath(); ctx.roundRect(px, py, pillW, 128, 64); ctx.fill();
            ctx.fillStyle = theme.bg; ctx.font = F(700, 28); ctx.fillText(label, px + 40, py + 48);
            ctx.font = F(900, 46); ctx.fillText(fit(ctx, value, pillW - 80), px + 40, py + 102);
        });
    });
    y += 370;
    ctx.fillStyle = theme.ink;
    // paylaşım bağlantısında görev adları gizlenebilir: bölüm hiç çizilmez
    if (content.top.length) {
        { const yy = y; show(REVEAL.top, () => { ctx.font = F(800, 30); ctx.fillText('YILIN GÖREVLERİ', X, yy); }); }
        y += 56;
        ctx.font = F(700, 38);
        content.top.forEach((line, i) => { const yy = y; show(REVEAL.top + 0.4 * (i + 1), () => { ctx.font = F(700, 38); ctx.fillText(fit(ctx, line, W), X, yy); }); y += 56; });
        y += 40;
    }
    { const yy = y; show(REVEAL.song, () => { ctx.font = F(800, 30); ctx.fillText('YILIN ŞARKISI', X, yy); }); }
    y += 60; ctx.font = F(800, 44);
    for (const line of wrap(ctx, content.song, W, 2)) { const yy = y; show(REVEAL.song + 0.2, () => { ctx.font = F(800, 44); ctx.fillText(line, X, yy); }); y += 56; }
    y += 40; ctx.font = F(600, 36);
    if (content.joke) for (const line of wrap(ctx, `“${content.joke}”`, W, 3)) { const yy = y; show(REVEAL.joke, () => { ctx.font = F(600, 36); ctx.globalAlpha *= 0.9; ctx.fillText(line, X, yy); }); y += 48; }
    show(REVEAL.footer, () => { ctx.font = F(800, 30); ctx.fillText(content.footer, X, SHARE_H - 80); });
    ctx.restore();
};

/** Kartın son (tam) hâli */
export const renderShareCard = (canvas: HTMLCanvasElement, content: ShareCardContent, theme: ShareTheme): void => {
    canvas.width = SHARE_W; canvas.height = SHARE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Tarayıcı çizime izin vermedi.');
    drawShareFrame(ctx, content, theme);
};

const saveBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
};

/** Kartı PNG olarak indirir (video kaydı desteklenmeyen tarayıcılar için) */
export const downloadShareCard = async (content: ShareCardContent, theme: ShareTheme, fileName: string): Promise<void> => {
    if (typeof document !== 'undefined' && document.fonts?.ready) await document.fonts.ready.catch(() => undefined);
    const canvas = document.createElement('canvas');
    renderShareCard(canvas, content, theme);
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('Görsel üretilemedi.');
    saveBlob(blob, fileName);
};

/** Tarayıcının kaydedebildiği ilk biçim: önce MP4/H.264 (paylaşması kolay), sonra WebM */
// H.264'süz MP4 (VP9) her yerde açılmadığından, H.264 yoksa WebM tercih edilir
const VIDEO_TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
/** Tarayıcının desteklediğini söylediği biçimler, tercih sırasıyla */
export const videoMimeTypes = (): string[] => {
    if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return [];
    const ok = VIDEO_TYPES.filter(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });
    // H.264'süz "video/mp4" (VP9 içerir) WebM'den sonra denenir
    return [...ok.filter(t => t.includes('avc1')), ...ok.filter(t => t.startsWith('video/webm')), ...ok.filter(t => t === 'video/mp4')];
};
export const videoSupported = (): boolean => videoMimeTypes().length > 0;

export interface ShareVideoSong { sound: SongSound; custom?: CustomSound }

/**
 * Biçimi kısa bir deneme kaydıyla sınar: bazı tarayıcılar biçimi "destekliyorum" deyip
 * kayıtta hata verir ya da boş veri üretir. Çalışan ilk biçim döner.
 */
export const probeMime = async (stream: MediaStream, mimes: string[], keepDrawing: () => void = () => undefined): Promise<string | undefined> => {
    for (const mimeType of mimes) {
        const ok = await new Promise<boolean>(resolve => {
            let rec: MediaRecorder;
            try { rec = new MediaRecorder(stream, { mimeType }); } catch { resolve(false); return; }
            let settled = false;
            const finish = (v: boolean) => { if (settled) return; settled = true; clearInterval(draw); try { if (rec.state !== 'inactive') rec.stop(); } catch { /* yok */ } resolve(v); };
            const draw = setInterval(keepDrawing, 50);
            rec.ondataavailable = e => { if (e.data.size > 0) finish(true); };
            rec.onerror = () => finish(false);
            try { rec.start(200); } catch { finish(false); return; }
            setTimeout(() => finish(false), 2500);
        });
        if (ok) return mimeType;
    }
    return undefined;
};

/**
 * Hikâye videosunu gerçek zamanlı kaydeder (~VIDEO_SECONDS sn).
 * Yüklenmiş şarkı en baştan, üretilen ton "Yılın şarkısı" belirdiğinde çalar.
 * Biçimler sırayla denenir (MP4/H.264 → WebM); video her zaman sesli kaydedilir, olmazsa hata verir.
 */
export const recordShareVideo = async (content: ShareCardContent, theme: ShareTheme, song: ShareVideoSong, onProgress?: (p: number) => void): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; withAudio: boolean }> => {
    const mimes = videoMimeTypes();
    if (!mimes.length) throw new Error('Bu tarayıcı video kaydını desteklemiyor. Chrome ya da Edge ile deneyin.');
    if (document.fonts?.ready) await document.fonts.ready.catch(() => undefined);
    const canvas = document.createElement('canvas');
    canvas.width = SHARE_W; canvas.height = SHARE_H;
    // Bazı tarayıcılar yalnız belgedeki canvas'tan kare alır: görünmez biçimde ekle
    Object.assign(canvas.style, { position: 'fixed', left: '-10000px', top: '0', width: '108px', height: '192px', pointerEvents: 'none' });
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); throw new Error('Tarayıcı çizime izin vermedi.'); }
    const first = () => drawShareFrame(ctx, content, theme, 0);
    first();
    const stream = canvas.captureStream(30);
    const Audio = audioContextCtor();
    const actx = Audio ? new Audio() : undefined;
    if (!actx) { canvas.remove(); throw new Error('Tarayıcı ses kaydına izin vermiyor; video sessiz olacağı için üretilmedi.'); }
    const withAudio = true;
    try {
        if (actx.state === 'suspended') await actx.resume().catch(() => undefined);
        const dest = actx.createMediaStreamDestination();
        // Ses izi örnek taşımazsa Chrome WebM kaydına hiç veri yazmaz (video boş / inmez):
        // şarkı başlayana dek duyulmayacak kadar kısık bir ton izi canlı tutar
        const keepAlive = actx.createOscillator(), hush = actx.createGain();
        hush.gain.value = 0.0001;
        keepAlive.connect(hush).connect(dest);
        keepAlive.start();
        dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
        // Yalnız sesli biçimler: video sessiz inmez
        const mimeType = await probeMime(stream, mimes, first);
        if (!mimeType) throw new Error('Tarayıcı sesli video kaydını başlatamadı. Chrome ya da Edge ile deneyin.');
        return await recordWith(mimeType, dest);
    } finally {
        stream.getTracks().forEach(tr => tr.stop());
        void actx?.close().catch(() => undefined);
        canvas.remove();
    }

    async function recordWith(mimeType: string, dest?: MediaStreamAudioDestinationNode): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; withAudio: boolean }> {
        const chunks: Blob[] = [];
        const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000, ...(withAudio ? { audioBitsPerSecond: 160_000 } : {}) });
        rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        const done = new Promise<void>((res, rej) => { rec.onstop = () => res(); rec.onerror = () => rej(new Error('Video kaydı yarıda kesildi.')); });
        rec.start(500);
        const t0 = performance.now();
        if (actx && dest && withAudio) {
            const at = actx.currentTime + 0.05;
            await scheduleSong(actx, dest, song.sound, song.custom, song.custom ? at : at + REVEAL.song, VIDEO_SECONDS - 0.2).catch(() => 0);
        }
        await new Promise<void>(res => {
            const tick = () => {
                const t = (performance.now() - t0) / 1000;
                drawShareFrame(ctx!, content, theme, t);
                onProgress?.(Math.min(1, t / VIDEO_SECONDS));
                if (t >= VIDEO_SECONDS) res();
                else if (document.hidden) setTimeout(tick, 33); else requestAnimationFrame(tick);
            };
            tick();
        });
        rec.stop();
        await done;
        const type = mimeType.split(';')[0];
        const blob = new Blob(chunks, { type });
        if (!blob.size) throw new Error('Video boş çıktı.');
        if (withAudio && !stream.getAudioTracks().length) throw new Error('Videoya ses eklenemedi.');
        return { blob, ext: type === 'video/mp4' ? 'mp4' : 'webm', withAudio };
    }
};

/** Blob'u dosya olarak indirir (kullanıcı tıklamasıyla çağrılmalı) */
export const saveVideoFile = (blob: Blob, fileName: string): void => saveBlob(blob, fileName);
