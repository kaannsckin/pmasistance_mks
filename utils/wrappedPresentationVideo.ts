/**
 * Wrapped sunumunun tamamını videoya döker: uygulamadaki hikâye gibi bütün slaytlar sırayla,
 * kendi süreleriyle; şarkı, şarkı slaytı açılınca başlar ve videonun sonuna dek (parça daha
 * kısaysa parçanın sonuna dek) çalar. Şarkının çaldığı yer videoda bellidir: şarkı slaytından
 * sonra altta "çalan şarkı" etiketi durur; etiketteki ekolayzır çubukları şarkının sesiyle oynar.
 *
 * Ekran paylaşımı istenmez: slaytların görüntüsü sayfada alınır (ModernWrapped › StoryExportStage,
 * html-to-image), burada canvas'a çizilip Web Audio sesiyle MediaRecorder'a kaydedilir. Kayıt
 * gerçek zamanlıdır (video süresi kadar sürer); dosya tarayıcıda kalır, hiçbir yere gönderilmez.
 */
import fixWebmDuration from 'fix-webm-duration';
import { probeMime, ShareVideoSong, videoMimeTypes } from './wrappedShareCard';
import { scheduleSong } from './wrappedSounds';

/** Video boyutu: hikâye kutusunun (440×820) oranı, 1080 genişlik (kodlayıcılar çift sayı ister) */
export const PRESENTATION_W = 1080, PRESENTATION_H = 2012;
/** Slaytlar arası geçiş (sn) */
export const FADE_SECONDS = 0.35;

export interface PresentationFrame {
    /** Slaytın görüntüsü (denetimler ve dolmakta olan çubuk olmadan) */
    image: CanvasImageSource;
    ms: number;
    /** Temanın yazı ve zemin rengi (ilerleme çubuğu, şarkı etiketi) */
    ink: string;
    bg: string;
    /** Bu slaytın ilerleme çubuğunun yeri (video pikseli) */
    bar?: { x: number; y: number; w: number; h: number };
}

export interface PresentationTimeline {
    /** Slaytların başlangıç anları (sn) */
    starts: number[];
    total: number;
    /** Şarkının başladığı an (sn); şarkı slaytı yoksa undefined */
    songAt?: number;
}

export const presentationTimeline = (ms: number[], songIndex: number): PresentationTimeline => {
    const starts: number[] = [];
    let t = 0;
    for (const m of ms) { starts.push(t); t += Math.max(0, m) / 1000; }
    return { starts, total: t, ...(songIndex >= 0 && songIndex < ms.length ? { songAt: starts[songIndex] } : {}) };
};

/** `t` anındaki slayt ve slaytın içindeki an (sn) */
export const slideAt = (tl: PresentationTimeline, t: number): { index: number; local: number } => {
    let index = 0;
    while (index + 1 < tl.starts.length && tl.starts[index + 1] <= t) index++;
    return { index, local: Math.max(0, t - (tl.starts[index] || 0)) };
};

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

const fitText = (ctx: CanvasRenderingContext2D, text: string, max: number) => {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
};

/** Ekolayzır çubuk sayısı */
export const EQ_BARS = 5;
/**
 * Frekans verisinden (AnalyserNode, 0–255) ekolayzır yükseklikleri (0–1): kulağın duyduğu
 * aralığa yakın, alçaktan tize doğru büyüyen bantlar.
 */
export const eqLevels = (bins: ArrayLike<number>, bars = EQ_BARS): number[] => {
    const n = bins.length;
    const out: number[] = [];
    for (let b = 0; b < bars; b++) {
        const from = Math.floor(Math.pow(n * 0.6, b / bars)), to = Math.max(from + 1, Math.floor(Math.pow(n * 0.6, (b + 1) / bars)));
        let sum = 0;
        for (let i = from; i < to && i < n; i++) sum += bins[i];
        out.push(Math.min(1, sum / Math.max(1, Math.min(to, n) - from) / 255));
    }
    return out;
};

/** Videonun `t` anındaki karesi; `levels`: şarkı etiketindeki ekolayzırın yükseklikleri (0–1) */
export const drawPresentationFrame = (ctx: CanvasRenderingContext2D, frames: PresentationFrame[], tl: PresentationTimeline, t: number, songLabel?: string, levels?: number[]): void => {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const { index, local } = slideAt(tl, t);
    const cur = frames[index];
    if (!cur) return;
    ctx.save();
    ctx.globalAlpha = 1;
    const fade = index > 0 ? Math.min(1, local / FADE_SECONDS) : 1;
    if (fade < 1) ctx.drawImage(frames[index - 1].image, 0, 0, W, H);
    ctx.globalAlpha = fade;
    ctx.drawImage(cur.image, 0, 0, W, H);
    ctx.globalAlpha = 1;
    // Dolmakta olan çubuk (öncekiler görüntüde dolu, sonrakiler boş)
    if (cur.bar) {
        const p = Math.min(1, local / (cur.ms / 1000));
        ctx.fillStyle = cur.ink;
        roundRect(ctx, cur.bar.x, cur.bar.y, Math.max(cur.bar.h, cur.bar.w * p), cur.bar.h, cur.bar.h / 2);
        ctx.fill();
    }
    // Şarkı çalarken altta etiket
    if (songLabel && tl.songAt !== undefined && t >= tl.songAt) {
        const a = Math.min(1, (t - tl.songAt) / 0.6);
        ctx.globalAlpha = a;
        ctx.font = '800 34px "Plus Jakarta Sans Variable", "Inter Variable", system-ui, sans-serif';
        const BW = 8, GAP = 6, eqW = EQ_BARS * BW + (EQ_BARS - 1) * GAP, EQH = 34;
        const text = fitText(ctx, songLabel, W - 260 - eqW);
        const w = ctx.measureText(text).width + eqW + 84, h = 76;
        const x = (W - w) / 2, y = H - h - 54;
        ctx.fillStyle = cur.ink;
        roundRect(ctx, x, y, w, h, h / 2);
        ctx.fill();
        ctx.fillStyle = cur.bg;
        // ekolayzır: sesle oynar; ses yoksa küçük, durağan çubuklar
        for (let i = 0; i < EQ_BARS; i++) {
            const lv = Math.max(0.18, Math.min(1, (levels?.[i] ?? 0) * 1.25));
            const bh = EQH * lv;
            roundRect(ctx, x + 32 + i * (BW + GAP), y + h / 2 + EQH / 2 - bh, BW, bh, BW / 2);
            ctx.fill();
        }
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + 32 + eqW + 20, y + h / 2 + 1);
    }
    ctx.restore();
};

export interface PresentationRecordOptions {
    frames: PresentationFrame[];
    /** Şarkı slaytının sırası (-1: yok) */
    songIndex: number;
    song: ShareVideoSong;
    /** Şarkı etiketi: "Şarkı — Sanatçı" */
    songLabel?: string;
    /** Kullanıcı tıklamasıyla açılmış ses bağlamı (tarayıcı sonradan açılanı susturabilir) */
    audio: AudioContext;
    onProgress?: (p: number) => void;
    signal?: AbortSignal;
}

/** Sunum videosunu kaydeder; video süresi kadar sürer */
export const recordPresentationVideo = async (o: PresentationRecordOptions): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> => {
    const mimes = videoMimeTypes();
    if (!mimes.length) throw new Error('Bu tarayıcı video kaydını desteklemiyor. Chrome, Edge ya da Firefox ile deneyin.');
    if (!o.frames.length) throw new Error('Sunumda slayt yok.');
    const tl = presentationTimeline(o.frames.map(f => f.ms), o.songIndex);
    const canvas = document.createElement('canvas');
    canvas.width = PRESENTATION_W; canvas.height = PRESENTATION_H;
    // Bazı tarayıcılar yalnız belgedeki canvas'tan kare alır: görünmez biçimde ekle
    Object.assign(canvas.style, { position: 'fixed', left: '-10000px', top: '0', width: '108px', height: '201px', pointerEvents: 'none' });
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); throw new Error('Tarayıcı çizime izin vermedi.'); }
    const first = () => drawPresentationFrame(ctx, o.frames, tl, 0, o.songLabel);
    first();
    const stream = canvas.captureStream(30);
    const actx = o.audio;
    try {
        if (actx.state === 'suspended') await actx.resume().catch(() => undefined);
        // Zaman ses saatinden okunur: bağlam çalışmıyorsa video hiç ilerlemez
        if (actx.state !== 'running') throw new Error('Tarayıcı sesi başlatamadı. Sayfaya bir kez tıklayıp yeniden deneyin.');
        const dest = actx.createMediaStreamDestination();
        // Ses izi örnek taşımazsa Chrome WebM kaydına hiç veri yazmaz: duyulmayacak kadar kısık ton
        const keepAlive = actx.createOscillator(), hush = actx.createGain();
        hush.gain.value = 0.0001;
        keepAlive.connect(hush).connect(dest);
        keepAlive.start();
        dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
        const mimeType = await probeMime(stream, mimes, first);
        if (!mimeType) throw new Error('Tarayıcı sesli video kaydını başlatamadı. Chrome, Edge ya da Firefox ile deneyin.');
        if (o.signal?.aborted) throw new DOMException('İptal edildi', 'AbortError');

        const chunks: Blob[] = [];
        // Slaytlar çoğunlukla durağan: 2,5 Mbit/sn 1080p'de net, 3 dakikalık video ~60 MB
        const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 160_000 });
        rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        const done = new Promise<void>((res, rej) => { rec.onstop = () => res(); rec.onerror = () => rej(new Error('Video kaydı yarıda kesildi.')); });
        rec.start(1000);
        // Zaman ses saatinden okunur: sekme arka planda kalsa da görüntü ve şarkı kaymaz
        const t0 = actx.currentTime + 0.05;
        // Şarkı karıştırıcıdan kayda gider; çözümleyici ekolayzırı oynatır
        const mix = actx.createGain();
        mix.connect(dest);
        const analyser = actx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.7;
        mix.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);
        if (tl.songAt !== undefined) {
            await scheduleSong(actx, mix, o.song.sound, o.song.custom, t0 + tl.songAt, Math.max(0.5, tl.total - tl.songAt - 0.1), true).catch(() => 0);
        }
        const aborted = await new Promise<boolean>(res => {
            const tick = () => {
                if (o.signal?.aborted) { res(true); return; }
                const t = Math.max(0, actx.currentTime - t0);
                analyser.getByteFrequencyData(bins);
                drawPresentationFrame(ctx, o.frames, tl, t, o.songLabel, eqLevels(bins));
                o.onProgress?.(Math.min(1, t / tl.total));
                if (t >= tl.total + 0.2) res(false);
                else if (document.hidden) setTimeout(tick, 40); else requestAnimationFrame(tick);
            };
            tick();
        });
        rec.stop();
        await done;
        if (aborted) throw new DOMException('İptal edildi', 'AbortError');
        const type = mimeType.split(';')[0];
        let blob = new Blob(chunks, { type });
        if (!blob.size) throw new Error('Video boş çıktı.');
        // MediaRecorder WebM'e süre yazmaz: oynatıcılar süreyi gösteremez, ileri saramaz
        if (type === 'video/webm') blob = await fixWebmDuration(blob, (tl.total + 0.2) * 1000, { logger: false }).catch(() => blob);
        return { blob, ext: type === 'video/mp4' ? 'mp4' : 'webm' };
    } finally {
        stream.getTracks().forEach(tr => tr.stop());
        void actx.close().catch(() => undefined);
        canvas.remove();
    }
};
