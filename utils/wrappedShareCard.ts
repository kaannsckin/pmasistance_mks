/**
 * Wrapped paylaşım kartı: 1080×1920 PNG (hikâye boyutu). Canvas 2D ile çizilir, ek kütüphane yok.
 * İçerik `shareCardContent` ile hazırlanır (testlenebilir), çizim `renderShareCard` ile yapılır.
 */
import { MONTHS_TR, WrappedSummary } from './wrapped';
import { taskJokes, yearSong } from './wrappedFun';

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
    persona: string;
    stats: [string, string][];
    top: string[];
    song: string;
    joke: string;
    footer: string;
}

export const shareCardContent = (s: WrappedSummary, name: string): ShareCardContent => {
    const song = yearSong(s);
    return {
        kicker: `${s.year} WRAPPED`,
        name,
        hours: num(s.totalHours),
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

export const renderShareCard = (canvas: HTMLCanvasElement, content: ShareCardContent, theme: ShareTheme): void => {
    canvas.width = SHARE_W; canvas.height = SHARE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Tarayıcı çizime izin vermedi.');
    const F = (w: number, px: number) => `${w} ${px}px "Plus Jakarta Sans Variable", "Inter Variable", system-ui, sans-serif`;
    // zemin ve poster şekilleri
    ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, SHARE_W, SHARE_H);
    ctx.fillStyle = theme.c; ctx.beginPath(); ctx.arc(SHARE_W - 120, 260, 340, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = theme.s1; ctx.lineWidth = 70; ctx.beginPath(); ctx.arc(140, SHARE_H - 120, 260, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = theme.s2;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { ctx.beginPath(); ctx.arc(780 + i * 36, 1500 + j * 36, 6, 0, Math.PI * 2); ctx.fill(); }
    const X = 84, W = SHARE_W - X * 2;
    ctx.fillStyle = theme.ink; ctx.textBaseline = 'alphabetic';
    let y = 190;
    ctx.font = F(800, 34); ctx.fillText(`${content.kicker} · ${content.name.toLocaleUpperCase('tr-TR')}`.slice(0, 60), X, y);
    y += 230;
    ctx.font = F(900, 230); ctx.fillText(content.hours, X - 6, y);
    y += 70; ctx.font = F(800, 52); ctx.fillText('saat', X, y);
    y += 110; ctx.font = F(900, 76);
    for (const line of wrap(ctx, content.persona, W, 2)) { ctx.fillText(line, X, y); y += 86; }
    // istatistik hapları
    y += 20;
    const pillW = (W - 24) / 2;
    content.stats.forEach(([label, value], i) => {
        const px = X + (i % 2) * (pillW + 24), py = y + Math.floor(i / 2) * 150;
        ctx.fillStyle = theme.ink; ctx.beginPath(); ctx.roundRect(px, py, pillW, 128, 64); ctx.fill();
        ctx.fillStyle = theme.bg; ctx.font = F(700, 28); ctx.fillText(label, px + 40, py + 48);
        ctx.font = F(900, 46); ctx.fillText(fit(ctx, value, pillW - 80), px + 40, py + 102);
    });
    y += 370;
    ctx.fillStyle = theme.ink;
    ctx.font = F(800, 30); ctx.fillText('YILIN GÖREVLERİ', X, y); y += 56;
    ctx.font = F(700, 38);
    for (const t of content.top) { ctx.fillText(fit(ctx, t, W), X, y); y += 56; }
    y += 40; ctx.font = F(800, 30); ctx.fillText('YILIN ŞARKISI', X, y); y += 60;
    ctx.font = F(800, 44); for (const line of wrap(ctx, content.song, W, 2)) { ctx.fillText(line, X, y); y += 56; }
    y += 40; ctx.font = F(600, 36); ctx.globalAlpha = 0.9;
    for (const line of wrap(ctx, `“${content.joke}”`, W, 3)) { ctx.fillText(line, X, y); y += 48; }
    ctx.globalAlpha = 1;
    ctx.font = F(800, 30); ctx.fillText(content.footer, X, SHARE_H - 90);
};

/** Kartı PNG olarak indirir */
export const downloadShareCard = async (content: ShareCardContent, theme: ShareTheme, fileName: string): Promise<void> => {
    if (typeof document !== 'undefined' && document.fonts?.ready) await document.fonts.ready.catch(() => undefined);
    const canvas = document.createElement('canvas');
    renderShareCard(canvas, content, theme);
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('Görsel üretilemedi.');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
};
