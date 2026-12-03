/**
 * Wrapped'ın esprili köşesi: "yılın en çok çalan şarkısı" ve görevlerle ilgili kısa espriler.
 * Hesap Wrapped özetinden yapılır; uzun analiz yok, tek satırlık şakalar.
 *
 * Sesler telifli kayıt değildir: tarayıcıda (Web Audio) üretilen kısa tonlardır
 * (kapı zili "ding-dong", zil tınısı, klavye tıkırtısı …).
 */
import type { WrappedSummary } from './wrapped';

export type SongSound = 'doorbell' | 'ring' | 'keyboard' | 'alarm' | 'siren' | 'lullaby';

export interface YearSong {
    id: string;
    /** Şarkı adı (eğlence amaçlı) */
    title: string;
    /** "Sanatçı" — esprili */
    artist: string;
    emoji: string;
    /** "x kez çalındı" — kayıt sayısından */
    plays: number;
    line: string;
    sound: SongSound;
}

const MAIL = /posta|mail|smtp|imap|pop3|spam|kutu|mailbox|ems|gelen kutusu|dkim|spf|dmarc/i;
const MEETING = /toplant|koordinasyon|görüşme|gorusme|sunum|teams|meet|daily|stand.?up|retro|demo|planlama/i;

const hits = (texts: string[], re: RegExp) => texts.filter(t => re.test(t)).length;

/** Özetin metinleri: görev adları, etiketler, bileşenler, türler, notlardaki sözcükler */
const textsOf = (s: WrappedSummary): string[] => [
    ...s.topIssues.map(i => i.title),
    ...s.labels.map(l => l.name),
    ...s.components.map(c => c.name),
    ...s.genres.map(g => g.name),
    ...s.words.map(w => w.word),
];

/** Kişinin yılının şarkısı: işin karakterine göre seçilir */
export const yearSong = (s: WrappedSummary): YearSong => {
    const texts = textsOf(s);
    const mail = hits(texts, MAIL);
    const meeting = hits(texts, MEETING);
    const bugShare = s.genres.find(g => /hata|bug/i.test(g.name))?.share ?? 0;
    const plays = s.entries;
    if (meeting >= 2 && meeting >= mail)
        return { id: 'ring', title: 'Teams Zil Sesi (Uzun Versiyon)', artist: 'Takvim Davetleri', emoji: '📞', plays, sound: 'ring', line: '"Bir dakikalık bir toplantı" yılın en uzun parçası oldu.' };
    if (mail >= 2)
        return { id: 'postman', title: 'Bak Postacı Geliyor', artist: 'SMTP & IMAP', emoji: '📬', plays, sound: 'doorbell', line: 'Gelen kutusu hiç boşalmadı; zil de hiç susmadı.' };
    if (bugShare >= 0.4)
        return { id: 'bug', title: 'Bug\'lar Uyumaz', artist: 'Yeniden Açılanlar', emoji: '🐞', plays, sound: 'alarm', line: 'Biri kapandı, ikisi "Reopened" diye geri geldi.' };
    if (s.highShare >= 0.4)
        return { id: 'siren', title: 'Acil, Çok Acil, En Acil', artist: 'Blocker Orkestrası', emoji: '🚨', plays, sound: 'siren', line: 'Önceliği "Low" olan bir iş hatırlıyor musun? Biz de.' };
    if (s.nightShare >= 0.2)
        return { id: 'night', title: 'Gece Yarısı Commit\'i', artist: 'Lo-fi Deploy', emoji: '🌙', plays, sound: 'lullaby', line: 'Saat 23:00\'ten sonra yazılan her kayda bir yıldız.' };
    return { id: 'keyboard', title: 'Klavye Tıkırtısı (Remastered)', artist: 'Sen ve Jira', emoji: '⌨️', plays, sound: 'keyboard', line: 'Yıl boyu repeat\'te kalan tek ses.' };
};

const fmt = (n: number) => Math.round(n).toLocaleString('tr-TR');

/** Görevlerle ilgili kısa espriler (en fazla dört satır) */
export const taskJokes = (s: WrappedSummary): string[] => {
    const out: string[] = [];
    const top = s.topIssues[0];
    if (top && top.share >= 0.15) out.push(`${top.key} seni ailenden çok gördü: yılının %${fmt(top.share * 100)} kadarı.`);
    if (s.oneHitWonders >= 3) out.push(`${fmt(s.oneHitWonders)} göreve bir kez uğradın: "Ben bakarım" dedin, baktın, gittin.`);
    if (s.loyal && s.loyal.months >= 3) out.push(`${s.loyal.key} ile ${fmt(s.loyal.months)} aydır birliktesiniz; artık resmi bir ilişki.`);
    if (hits(textsOf(s), /spam/i)) out.push('Spam filtresi seni de az kalsın filtreliyordu.');
    if (s.offDays.weekend >= 3) out.push(`${fmt(s.offDays.weekend)} hafta sonu çalıştın; Jira'nın da tatile ihtiyacı vardı.`);
    if (s.longestEntry.hours >= 8) out.push(`Tek kayıtta ${fmt(s.longestEntry.hours)} saat: kahve makinesi seni özledi.`);
    if (s.habits.exactDayShare >= 0.6) out.push('Günlerin çoğu tam 8,0 saat: saat mi tutuyorsun, metronom mu?');
    if (!out.length) out.push('Bu yıl görevlerin seninle gurur duyuyor. Biz de.');
    return out.slice(0, 4);
};

// ---------------------------------------------------------------- ses (Web Audio, kendi tonlarımız)

type Note = [freq: number, start: number, dur: number, type?: OscillatorType, gain?: number];

const PATTERNS: Record<SongSound, Note[]> = {
    // kapı zili: ding-dong (iki kez)
    doorbell: [[659, 0, 0.6, 'sine', 0.35], [523, 0.55, 0.9, 'sine', 0.35], [659, 1.7, 0.6, 'sine', 0.35], [523, 2.25, 0.9, 'sine', 0.35]],
    // zil: yükselen üçlü, iki kez (genel bir zil tınısı)
    ring: [[784, 0, 0.14, 'triangle'], [988, 0.16, 0.14, 'triangle'], [1175, 0.32, 0.22, 'triangle'], [784, 0.9, 0.14, 'triangle'], [988, 1.06, 0.14, 'triangle'], [1175, 1.22, 0.22, 'triangle']],
    keyboard: Array.from({ length: 14 }, (_, i): Note => [1800 + (i % 3) * 400, i * 0.11 + (i % 4 === 0 ? 0.05 : 0), 0.025, 'square', 0.08]),
    alarm: Array.from({ length: 6 }, (_, i): Note => [i % 2 ? 660 : 880, i * 0.25, 0.2, 'square', 0.12]),
    siren: Array.from({ length: 8 }, (_, i): Note => [i % 2 ? 600 : 900, i * 0.3, 0.3, 'sawtooth', 0.1]),
    lullaby: [[523, 0, 0.4, 'sine'], [659, 0.45, 0.4, 'sine'], [784, 0.9, 0.6, 'sine'], [659, 1.55, 0.4, 'sine'], [523, 2.0, 0.8, 'sine']],
};

export const songDuration = (sound: SongSound): number => Math.max(...PATTERNS[sound].map(([, s, d]) => s + d));

/** Sesi çalar; çalınamazsa (tarayıcı izin vermezse) sessizce false döner */
export const playSongSound = (sound: SongSound): boolean => {
    const Ctx = typeof window !== 'undefined' ? (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
    if (!Ctx) return false;
    try {
        const ctx = new Ctx();
        const t0 = ctx.currentTime + 0.02;
        for (const [freq, start, dur, type = 'sine', gain = 0.2] of PATTERNS[sound]) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t0 + start);
            g.gain.setValueAtTime(0.0001, t0 + start);
            g.gain.exponentialRampToValueAtTime(gain, t0 + start + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
            osc.connect(g).connect(ctx.destination);
            osc.start(t0 + start);
            osc.stop(t0 + start + dur + 0.05);
        }
        setTimeout(() => { void ctx.close().catch(() => undefined); }, (songDuration(sound) + 0.5) * 1000);
        return true;
    } catch {
        return false;
    }
};
