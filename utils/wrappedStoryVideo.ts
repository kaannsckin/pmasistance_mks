/**
 * Wrapped sunumunun tamamını videoya kaydeder: hikâye baştan sona kendiliğinden oynarken
 * sekmenin görüntüsü (tarayıcının "bu sekmeyi paylaş" izniyle, `getDisplayMedia`) hikâye
 * kutusuna kırpılarak (Region Capture, `cropTo`) ve çalan şarkı (Web Audio) tek dosyaya yazılır.
 * Görüntü yalnız bu sekmeden alınır, kayıt tarayıcıda kalır; hiçbir yere gönderilmez.
 */
import { probeMime, videoMimeTypes } from './wrappedShareCard';
import { audioContextCtor, setSongTap } from './wrappedSounds';

/** Bu tarayıcıda sunum kaydı yapılabilir mi (sekme yakalama + MediaRecorder) */
export const storyCaptureSupported = (): boolean =>
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function' && videoMimeTypes().length > 0 && !!audioContextCtor();

/**
 * Sekme paylaşım iznini ister (kullanıcı tıklamasının hemen ardından çağrılmalı).
 * Chrome / Edge yalnız bu sekmeyi önerir; başka tarayıcı pencere seçtirebilir.
 */
export const requestTabCapture = async (): Promise<MediaStream> => {
    try {
        return await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: 30 },
            audio: false,
            // Chrome: yalnız bu sekme önerilir, sekme değiştirilemez
            preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude',
        } as DisplayMediaStreamOptions);
    } catch (e) {
        const name = (e as Error)?.name;
        throw new Error(name === 'NotAllowedError'
            ? 'Sunumu kaydetmek için tarayıcının "bu sekmeyi paylaş" isteğine izin verin.'
            : `Sekme görüntüsü alınamadı (${(e as Error)?.message || name}).`);
    }
};

export interface StoryRecorder {
    /** Kaydı bitirir; video dosyası döner */
    finish: () => Promise<{ blob: Blob; ext: 'mp4' | 'webm' }>;
    /** Kaydı iptal eder (dosya üretilmez) */
    cancel: () => void;
}

/**
 * Kaydı başlatır: görüntü `el`'e kırpılır (destekleniyorsa), şarkı kayda da gider.
 * `onEnded`: kullanıcı paylaşımı tarayıcıdan durdurursa çağrılır.
 */
export const startStoryRecording = async (display: MediaStream, el: HTMLElement, onEnded: () => void): Promise<StoryRecorder> => {
    const video = display.getVideoTracks()[0];
    if (!video) throw new Error('Sekme görüntüsü alınamadı.');
    const Ctx = audioContextCtor();
    if (!Ctx) throw new Error('Tarayıcı ses kaydına izin vermiyor; video sessiz olacağı için üretilmedi.');
    // Yalnız hikâye kutusu görünsün (Chrome / Edge); desteklenmezse bütün sekme kaydedilir
    const W = window as unknown as { CropTarget?: { fromElement: (e: Element) => Promise<unknown> } };
    const croppable = video as MediaStreamTrack & { cropTo?: (t: unknown) => Promise<void> };
    if (W.CropTarget && typeof croppable.cropTo === 'function') {
        try { await croppable.cropTo(await W.CropTarget.fromElement(el)); } catch { /* bütün sekme */ }
    }
    const ctx = new Ctx();
    if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
    const dest = ctx.createMediaStreamDestination();
    // Ses izi örnek taşımazsa Chrome WebM kaydına hiç veri yazmaz: duyulmayacak kadar kısık ton
    const keepAlive = ctx.createOscillator(), hush = ctx.createGain();
    hush.gain.value = 0.0001;
    keepAlive.connect(hush).connect(dest);
    keepAlive.start();
    const stream = new MediaStream([video, ...dest.stream.getAudioTracks()]);
    const stopAll = () => {
        setSongTap(undefined);
        display.getTracks().forEach(t => t.stop());
        dest.stream.getTracks().forEach(t => t.stop());
        void ctx.close().catch(() => undefined);
    };
    const mimeType = await probeMime(stream, videoMimeTypes());
    if (!mimeType) { stopAll(); throw new Error('Tarayıcı sesli video kaydını başlatamadı. Chrome ya da Edge ile deneyin.'); }
    const chunks: Blob[] = [];
    // Uzun kayıt (birkaç dakika): makul dosya boyutu için orta bit hızı
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_000_000, audioBitsPerSecond: 160_000 });
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise<void>((res, rej) => { rec.onstop = () => res(); rec.onerror = () => rej(new Error('Video kaydı yarıda kesildi.')); });
    let cancelled = false;
    video.addEventListener('ended', () => { if (!cancelled && rec.state !== 'inactive') { cancelled = true; rec.stop(); stopAll(); onEnded(); } });
    setSongTap({ ctx, node: dest });
    rec.start(1000);
    return {
        finish: async () => {
            if (cancelled) throw new Error('Kayıt durduruldu.');
            cancelled = true;
            if (rec.state !== 'inactive') rec.stop();
            try { await stopped; } finally { stopAll(); }
            const type = mimeType.split(';')[0];
            const blob = new Blob(chunks, { type });
            if (!blob.size) throw new Error('Video boş çıktı.');
            return { blob, ext: type === 'video/mp4' ? 'mp4' : 'webm' };
        },
        cancel: () => {
            if (cancelled) return;
            cancelled = true;
            if (rec.state !== 'inactive') rec.stop();
            stopAll();
        },
    };
};
