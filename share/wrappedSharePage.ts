/**
 * Paylaşılan Wrapped kartı sayfası (wrapped-paylas.html). Uygulamadan bağımsızdır: React, oturum,
 * bulut bağlantısı ya da uygulamaya giden bağlantı yoktur; yalnız bağlantıdaki kartı oynatır.
 */
import '@fontsource-variable/plus-jakarta-sans';
import { decodeSharePayload, publicWrappedSharingEnabled } from '../utils/wrappedShareLink';
import { drawShareFrame, REVEAL, SHARE_THEMES, VIDEO_SECONDS } from '../utils/wrappedShareCard';
import { audioContextCtor, scheduleSong } from '../utils/wrappedSounds';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const main = async () => {
    if (!publicWrappedSharingEnabled()) {
        $('msg').textContent = 'Bu kurulumda Wrapped bağlantıları kapalı.';
        $('msg').hidden = false;
        return;
    }
    // Bağlantı verisi yalnız `#` kısmında: sunucu günlüklerine düşmez
    const payload = await decodeSharePayload(location.hash);
    if (!payload) { $('msg').hidden = false; return; }
    const { content, sound } = payload;
    const theme = SHARE_THEMES[payload.theme];
    document.title = `${content.name ? `${content.name} · ` : ''}${content.kicker || 'PlanAsistan Wrapped'}`;
    const canvas = $<HTMLCanvasElement>('card');
    const ctx = canvas.getContext('2d');
    if (!ctx) { $('msg').hidden = false; return; }
    $('stage').hidden = false;
    await document.fonts?.ready.catch(() => undefined);
    drawShareFrame(ctx, content, theme);

    let raf = 0, audio: AudioContext | undefined;
    const play = () => {
        cancelAnimationFrame(raf);
        void audio?.close().catch(() => undefined);
        $('play').hidden = true; $('again').hidden = true;
        const Ctx = audioContextCtor();
        if (Ctx) {
            audio = new Ctx();
            void audio.resume().catch(() => undefined);
            void scheduleSong(audio, audio.destination, sound, undefined, audio.currentTime + REVEAL.song).catch(() => undefined);
        }
        const t0 = performance.now();
        const frame = (now: number) => {
            const t = (now - t0) / 1000;
            drawShareFrame(ctx, content, theme, t);
            if (t < VIDEO_SECONDS) raf = requestAnimationFrame(frame);
            else { drawShareFrame(ctx, content, theme); $('again').hidden = false; }
        };
        raf = requestAnimationFrame(frame);
    };
    $('play').addEventListener('click', play);
    $('again').addEventListener('click', play);
    $('play').focus();
};

void main();
