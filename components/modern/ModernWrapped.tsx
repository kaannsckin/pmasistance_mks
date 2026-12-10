import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Leave, Person, Project, WrappedSlidesConfig, WrappedSongsConfig } from '../../types';
import { effectiveCapacity } from '../../utils/availability';
import { isIsoDay, parseIsoDay } from '../../utils/calendarRange';
import { isHalfDay, isWorkday } from '../../utils/planning/workdays';
import { HOURS_PER_DAY } from '../../utils/workforce';
import { Identity } from '../../utils/rbac';
import { jiraLocalDay } from '../../utils/jiraHistory';
import { getWorklogTimeZone } from '../../utils/workforce';
import { ISSUE_TYPE_LABELS } from '../../utils/planning/lifecycle';
import {
    assignPersonas, computeWrapped, DINAMO_RATIO, funEquivalents, TERSE_WORDS, yearDative, MONTHS_TR, WEEKDAYS_TR, WrappedIssue, WrappedPersonaId, WrappedPersonOption, wrappedPeople, wrappedPersonKey,
    WrappedRow, WrappedSummary, WrappedTaskInfo,
} from '../../utils/wrapped';
import { taskJokes, YearSong } from '../../utils/wrappedFun';
import { songForPerson } from '../../utils/wrappedSongs';
import { arrangeSlides, CUSTOM_PREFIX, fillTemplate, slideVars } from '../../utils/wrappedSlides';
import { getFontEmbedCSS, toCanvas } from 'html-to-image';
import { downloadShareCard, SHARE_THEMES, shareCardContent, videoSupported } from '../../utils/wrappedShareCard';
import { audioContextCtor, fadeOutSong, getSongSound, isLocalApp, playSong, stopSong } from '../../utils/wrappedSounds';
import { cloudSoundsReachable } from '../../utils/cloudSounds';
import { PRESENTATION_H, PRESENTATION_W, PresentationFrame, recordPresentationVideo } from '../../utils/wrappedPresentationVideo';
import { sampleWrappedRows } from '../../utils/wrappedSample';
import { useModalFocus } from '../useModalFocus';
import { buildShareLink, publicWrappedSharingEnabled, shareBaseUrl, sharePayloadFor } from '../../utils/wrappedShareLink';
import { Icon } from './icons';
import JiraKeyLink from './JiraKeyLink';
import TaskKeyButton from './TaskKeyButton';
import { projectJiraKey } from './useJiraTimesheet';
import { useWrappedWorklogs } from './useWrappedWorklogs';

/**
 * Wrapped: kişinin yılını Jira çalışma kayıtlarından (worklog) Spotify Wrapped
 * tarzı hikâye olarak anlatır. Proje yöneticisi kendi projelerinin kayıtlarında
 * görünen herkesi seçebilir; diğer kullanıcılar yalnız kendi yılını görür
 * (görünürlük zaman çizelgesiyle aynı, bkz. useWrappedWorklogs).
 */

interface Props {
    projects: Project[];
    people: Person[];
    identity: Identity;
    onOpenTask: (projectId: string, taskId: string) => void;
    /** Kapasite (doluluk, Dinamo) için izinler */
    leaves: Leave[];
    /** Yöneticinin şarkıları ve kişi atamaları */
    wrappedSongs?: WrappedSongsConfig;
    personalWorkspace?: boolean;
    /** Yönetici konsolundaki slayt düzeni (gizlenen / sıralanan / eklenen slaytlar) */
    wrappedSlides?: WrappedSlidesConfig;
}

/**
 * Atanmış şarkının dosyası ne ses klasöründe ne bulutta varsa slaytta not. Şarkıyı hikâye çalar: şarkı slaytı
 * açılınca başlar ve sunumun sonuna dek sürer (çal / süre düğmesi yok).
 */
const SongMissingNote: React.FC<{ song: YearSong }> = ({ song }) => {
    const [missing, setMissing] = useState<'absent' | 'offline'>();
    useEffect(() => {
        let alive = true;
        setMissing(undefined);
        // bulut oturumu yoksa dosya bulutta olsa da okunamaz: nedeni ayrı söylenir
        if (song.managed) void getSongSound(song).then(async c => {
            const why = c ? undefined : (await cloudSoundsReachable()) ? 'absent' : 'offline';
            if (alive) setMissing(why);
        });
        return () => { alive = false; };
    }, [song.id, song.file]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!missing) return null;
    return <p className="text-[13px] opacity-80 m-0">🎵 {missing === 'offline'
        ? `${song.file} buluttan okunamadı: bu uygulamada bulut çalışma alanına bağlanıp oturum açın; o zamana kadar kısa bir ton çalar.`
        : `${song.file} ${isLocalApp() ? 'ses klasöründe ve bulutta' : 'bulutta'} yok; kısa bir ton çaldı.`}</p>;
};

/** Sunum kaydı: hikâye baştan sona kendiliğinden oynar, kutusu videoya kaydedilir */

const fmtNum = (n: number, digits = 0) => n.toLocaleString('tr-TR', { maximumFractionDigits: digits });
const fmtH = (n: number) => `${fmtNum(n, n < 10 ? 1 : 0)} saat`;
const fmtDay = (day: string, weekday = false) => new Date(`${day}T00:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(weekday ? { weekday: 'long' } : {}) });

const PERSONA_THEME: Record<WrappedPersonaId, number> = {
    firefighter: 7, collector: 5, crisis: 7, unsung: 3, live: 3, archaeologist: 7, fridayBatch: 2, monthEnd: 4, oracle: 0, meticulous: 5, oneStroke: 6, clockwork: 8, extraMile: 2, precise: 1,
    novelist: 4, silent: 8, ghost: 0, multitask: 5, night: 1, early: 6, bug: 3, focus: 4, explorer: 5, weekend: 7, steady: 1,
};
const fmt1 = (n: number) => fmtNum(n, 1);
const PRIORITY_LABELS = { Blocker: 'Blocker', High: 'Yüksek', Medium: 'Orta', Low: 'Düşük' } as const;
const pctOf = (n: number) => `%${fmtNum(n * 100)}`;
/** Saat dağılımı anlatmaya değer mi (herkes 08–17 arası giriyorsa değil) */
const clockMeaningful = (s: WrappedSummary) => {
    if (!s.byHour.length || s.peakHour === undefined) return false;
    const total = s.byHour.reduce((a, b) => a + b, 0) || 1;
    return s.nightShare + s.earlyShare >= 0.05 || s.byHour[s.peakHour] / total < 0.35;
};

/** Sayıyı sıfırdan sayarak gösterir (hareket azaltma tercihinde doğrudan) */
/** Sunum videosunun kareleri çiziliyor: sayaçlar saymadan son değeriyle görünür */
const StillFrame = createContext(false);

const CountUp: React.FC<{ value: number; digits?: number; duration?: number }> = ({ value, digits = 0, duration = 1200 }) => {
    const still = useContext(StillFrame);
    const [shown, setShown] = useState(value);
    useEffect(() => {
        if (still || typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setShown(value); return; }
        let frame = 0;
        const start = performance.now();
        const tick = (now: number) => {
            const t = Math.min(1, (now - start) / duration);
            setShown(value * (1 - Math.pow(1 - t, 3)));
            if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [value, duration, still]);
    return <span className="m-tabular">{fmtNum(shown, digits)}</span>;
};

/** Görev kodu: projede karşılığı varsa ayrıntı düğmesi, yoksa Jira bağlantısı (AGENTS.md) */
const IssueKey: React.FC<{ issueKey: string; title: string; tasks: Map<string, WrappedTaskInfo>; onOpen: (info: WrappedTaskInfo) => void; light?: boolean }> = ({ issueKey, title, tasks, onOpen, light }) => {
    const info = tasks.get(issueKey.toUpperCase());
    if (info) return <TaskKeyButton task={{ jiraId: issueKey, name: info.name }} onOpen={() => onOpen(info)} className={light ? 'wr-key' : ''} />;
    return <JiraKeyLink issueKey={issueKey} title={title} className={`font-semibold text-[13px] ${light ? 'wr-key-link' : ''}`} />;
};

/** Grafik: 150 px yükseklik, altta 16 px etiket */
const BAR_AREA = 134, BAR_LABEL = 16;
const Bars: React.FC<{ values: number[]; labels: string[]; highlight: number | ((v: number, i: number) => boolean); label: string; max?: number; line?: number }> = ({ values, labels, highlight, label, max: fixedMax, line }) => {
    const max = fixedMax ?? Math.max(...values, 1);
    const peak = (v: number, i: number) => (typeof highlight === 'function' ? highlight(v, i) : i === highlight);
    return (
        <div className="wr-bars" role="img" aria-label={label}>
            {line !== undefined && <div className="wr-bars-line" style={{ bottom: `${BAR_LABEL + (line / max) * BAR_AREA}px` }} aria-hidden="true" />}
            {values.map((v, i) => (
                <div key={i} className="wr-bar-col">
                    <div className={`wr-bar ${peak(v, i) ? 'is-peak' : ''}`} style={{ height: `${Math.max(4, (Math.min(v, max) / max) * BAR_AREA)}px` }} />
                    <span>{labels[i]}</span>
                </div>
            ))}
        </div>
    );
};

/** Poster şekilleri: tür, konum/boyut (yüzde) ve dönüş açısı */
type Shape = { kind: 'circle' | 'dot' | 'ring' | 'blob' | 'pill' | 'pill-alt' | 'stripes' | 'dots' | 'wave'; style: React.CSSProperties; r?: number };
const DECO: Record<'hero' | number, Shape[]> = {
    0: [{ kind: 'circle', style: { top: '-16%', right: '-28%', width: '78%' } }, { kind: 'ring', style: { bottom: '-12%', left: '-18%', width: '56%' } }, { kind: 'dots', style: { bottom: '14%', right: '6%', width: '30%' } }],
    1: [{ kind: 'blob', style: { top: '-14%', left: '-24%', width: '66%' }, r: 20 }, { kind: 'stripes', style: { bottom: '6%', right: '-12%', width: '72%', height: '9%' }, r: -14 }, { kind: 'dot', style: { top: '12%', right: '10%', width: '13%' } }],
    2: [{ kind: 'pill', style: { top: '5%', right: '-38%', width: '100%', height: '13%' }, r: -24 }, { kind: 'pill-alt', style: { bottom: '4%', left: '-46%', width: '100%', height: '12%' }, r: -24 }, { kind: 'wave', style: { bottom: '13%', right: '-12%', width: '42%' } }],
    3: [{ kind: 'ring', style: { top: '-10%', right: '-16%', width: '62%' } }, { kind: 'blob', style: { bottom: '-22%', right: '-18%', width: '64%' }, r: 140 }, { kind: 'dots', style: { top: '9%', left: '5%', width: '32%' } }],
    4: [{ kind: 'circle', style: { bottom: '-30%', left: '-20%', width: '95%' } }, { kind: 'wave', style: { top: '11%', left: '6%', width: '52%' } }, { kind: 'dot', style: { top: '8%', right: '-6%', width: '30%' } }],
    hero: [{ kind: 'circle', style: { top: '-55%', right: '-6%', width: '34%' } }, { kind: 'ring', style: { bottom: '-48%', right: '28%', width: '20%' } }, { kind: 'stripes', style: { top: '-8%', left: '46%', width: '18%', height: '40%' }, r: 0 }],
};
const WAVE = <svg viewBox="0 0 100 24" aria-hidden="true"><path d="M2 12 Q 14.5 -2 27 12 T 52 12 T 77 12 T 98 12" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" /></svg>;
const WrappedDeco: React.FC<{ variant: keyof typeof DECO }> = ({ variant }) => (
    <div className="wr-deco" aria-hidden="true">
        {DECO[variant].map((shape, i) => (
            <span key={i} className={`wr-shape s-${shape.kind === 'pill-alt' ? 'pill is-alt' : shape.kind}`} style={{ ...shape.style, ['--r' as string]: `${shape.r || 0}deg` }}>
                {shape.kind === 'wave' && WAVE}
            </span>
        ))}
    </div>
);

/** Hareketli ekolayzır çubukları (şarkı çalarken) */
const Equalizer: React.FC = () => <span className="wr-eq" aria-hidden="true"><i /><i /><i /><i /><i /></span>;

interface Slide { id: string; theme: number; body: React.ReactNode; /** slaytın süresi (varsayılan SLIDE_MS) */ ms?: number }

const buildSlides = (s: WrappedSummary, name: string, firstName: string, tasks: Map<string, WrappedTaskInfo>, open: (info: WrappedTaskInfo) => void, song: YearSong): Slide[] => {
    const slides: Slide[] = [];
    const top = s.topIssues[0];
    const key = (k: string, title: string) => <IssueKey issueKey={k} title={title} tasks={tasks} onOpen={open} light />;
    slides.push({ id: 'intro', theme: 0, body: <>
        <p className="wr-kicker">{s.year} Wrapped</p>
        <p className="wr-lead">Bu yıl Spotify listeni Instagram'da paylaşamadıysan ya da liste beklediğin gibi gelmediyse…</p>
        <h2 className="wr-display">Üzülme {firstName}, daha kötü haberim var:</h2>
        <p className="wr-word is-long">Jira Wrapped seninle!</p>
        <p className="wr-lead">{fmtNum(s.entries)} çalışma kaydının içinden en iyi anları seçtik. Hazır mısın?</p>
    </> });
    const nc = s.newcomer;
    if (nc) slides.push({ id: 'welcome', theme: 3, body: <>
        <p className="wr-kicker">Hoş geldin 🌱</p>
        <h2 className="wr-display">Kısa sürede çok şey başardın.</h2>
        <p className="wr-lead">{MONTHS_TR[new Date(`${nc.joined}T00:00:00`).getMonth()]} ayında aramıza katıldın. O günden beri:</p>
        <ul className="wr-list">
            <li>{fmtH(nc.hours)} emek</li>
            <li>{fmtNum(nc.issues)} farklı görev</li>
            <li>İş günü başına {fmt1(nc.perWorkday)} saat{nc.topPercent ? ` · ekipte ilk %${nc.topPercent}` : ''}</li>
        </ul>
    </> });
    slides.push({ id: 'hours', theme: 1, body: <>
        <p className="wr-kicker">Bu yıl Jira'ya tam</p>
        <p className="wr-huge"><CountUp value={Math.round(s.totalHours)} /></p>
        <p className="wr-title">saat yazdın.</p>
        <p className="wr-lead">Bu, {fmtNum(s.totalHours / 8, 0)} tam iş günü demek. Ya da:</p>
        <ul className="wr-list">{funEquivalents(s.totalHours).map(line => <li key={line}>{line}</li>)}</ul>
    </> });
    slides.push({ id: 'issues', theme: 2, body: <>
        <p className="wr-kicker">Toplam</p>
        <p className="wr-huge"><CountUp value={s.distinctIssues} /></p>
        <p className="wr-title">farklı göreve dokundun.</p>
        <p className="wr-lead">{fmtNum(s.activeDays)} farklı günde kayıt girdin.{s.oneHitWonders > 0 && <> Bunların {fmtNum(s.oneHitWonders)} tanesi <b>tek seferlik hit</b>: bir kez uğradın, bir daha dönmedin.</>}</p>
    </> });
    slides.push({ id: 'top1', theme: 3, body: <>
        <p className="wr-kicker">Yılın bir numarası</p>
        <div className="wr-spot">{key(top.key, top.title)}</div>
        <h2 className="wr-title">{top.title}</h2>
        <p className="wr-lead"><b>{fmtH(top.hours)}</b> · {fmtNum(top.entries)} kayıt · yılının <b>%{fmtNum(top.share * 100)}</b> kadarı.</p>
        <p className="wr-lead">{fmtDay(top.first)} tarihinde başladı, {fmtDay(top.last)} tarihine kadar seni bırakmadı.</p>
    </> });
    if (s.topIssues.length > 1) slides.push({ id: 'top5', theme: 4, body: <>
        <p className="wr-kicker">En çok çalıştığın görevler</p>
        <ol className="wr-top">
            {s.topIssues.map((issue: WrappedIssue, i) => (
                <li key={issue.key}>
                    <span className="wr-rank">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">{key(issue.key, issue.title)}<span className="wr-top-hours">{fmtH(issue.hours)}</span></div>
                        <p className="wr-top-title">{issue.title}</p>
                    </div>
                </li>
            ))}
        </ol>
    </> });
    // Şarkı bu slaytta başlar ve sunumun sonuna dek çalar
    slides.push({ id: 'song', theme: 8, body: <>
        <div className="wr-np-head"><Equalizer /><span>Bu yıl senin şarkın</span></div>
        <div className="wr-vinyl" aria-hidden="true"><i className="wr-vinyl-disc" /><span>{song.emoji}</span></div>
        <h2 className="wr-song-title">{song.title}</h2>
        <p className="wr-title">{song.artist}</p>
        <p className="wr-song-line">{song.line}</p>
        <SongMissingNote song={song} />
    </> });
    if (s.genres.length && s.genres[0].name !== 'Diğer') slides.push({ id: 'genres', theme: 5, body: <>
        <p className="wr-kicker">En çok dinlediğin türler</p>
        <h2 className="wr-title">Senin türün: {s.genres[0].name}</h2>
        <div className="wr-genres">{s.genres.slice(0, 4).map(g => (
            <div key={g.name} className="wr-genre"><span>{g.name}</span><div className="wr-meter"><div style={{ width: `${g.share * 100}%` }} /></div><b>%{fmtNum(g.share * 100)}</b></div>
        ))}</div>
        {s.components.length > 0 && <p className="wr-lead">En sık çaldığın bileşenler: {s.components.map(c => c.name).join(', ')}.</p>}
    </> });
    if (s.labels.length) slides.push({ id: 'labels', theme: 4, body: <>
        <p className="wr-kicker">Etiketlerin</p>
        <p className={`wr-word ${s.labels[0].name.length > 14 ? 'is-xlong' : s.labels[0].name.length > 8 ? 'is-long' : ''}`}>#{s.labels[0].name}</p>
        <p className="wr-title">yılın etiketi oldu.</p>
        <div className="wr-genres">{s.labels.map(l => (
            <div key={l.name} className="wr-genre"><span className="truncate" title={l.name}>{l.name}</span><div className="wr-meter"><div style={{ width: `${l.share * 100}%` }} /></div><b>{pctOf(l.share)}</b></div>
        ))}</div>
        <p className="wr-lead">{fmtNum(s.distinctLabels)} farklı etikete dokundun.
            {s.labelChampion[0] && <> «<b>{s.labelChampion[0].name}</b>» etiketinde ekipte en çok emeği sen verdin ({fmtH(s.labelChampion[0].hours)}; ikinci sıradaki {fmtH(s.labelChampion[0].runnerUp)}).</>}</p>
    </> });
    if (s.priorities.length) {
        const blocker = s.priorities[0];
        slides.push({ id: 'priority', theme: s.highShare >= 0.4 ? 7 : 5, body: <>
            <p className="wr-kicker">Öncelik karnesi</p>
            <p className="wr-huge">{pctOf(s.highShare)}</p>
            <p className="wr-title">zamanın Blocker ve High işlerde geçti.</p>
            <div className="wr-genres">{s.priorities.map(pr => (
                <div key={pr.name} className="wr-genre"><span>{PRIORITY_LABELS[pr.name]}</span><div className="wr-meter"><div style={{ width: `${pr.share * 100}%` }} /></div><b>{pctOf(pr.share)}</b></div>
            ))}</div>
            <p className="wr-lead">{blocker.issues ? <>{fmtNum(blocker.issues)} blocker kaydına el attın; toplam {fmtH(blocker.hours)}. Engel kaldırmak senin işin.</> : <>Bu yıl hiç blocker'a dokunmadın. Ya şanslıydın ya da yangını çıkmadan söndürdün.</>}</p>
        </> });
    }
    slides.push({ id: 'months', theme: 6, body: <>
        <p className="wr-kicker">Yılın ritmi</p>
        <h2 className="wr-title">En yoğun ayın {MONTHS_TR[s.peakMonth]} oldu.</h2>
        <Bars values={s.byMonth} labels={MONTHS_TR.map(m => m.slice(0, 3))} highlight={s.peakMonth} label={`Aylara göre saat; en yoğun ay ${MONTHS_TR[s.peakMonth]}`} />
        <p className="wr-lead">{MONTHS_TR[s.peakMonth]} ayında {fmtH(s.byMonth[s.peakMonth])}. Favori günün ise <b>{WEEKDAYS_TR[s.favoriteWeekday]}</b>.</p>
    </> });
    const u = s.utilization;
    if (u) {
        const dinamo = s.awards.some(a => a.id === 'dinamo');
        const max = Math.max(1, ...u.months.map(m => m.ratio));
        slides.push({ id: 'capacity', theme: dinamo ? 7 : 1, body: <>
            <p className="wr-kicker">{s.newcomer ? 'Katıldığından bu yana' : 'Ocaktan bu yana'} doluluk</p>
            <p className="wr-huge">{pctOf(u.ratio)}</p>
            <p className="wr-title">{dinamo ? 'Dinamo! ⚡ Kapasiteni sonuna kadar kullandın.' : 'kapasiten Jira\'ya işlendi.'}</p>
            <Bars values={u.months.map(m => m.ratio)} labels={u.months.map(m => MONTHS_TR[m.month].slice(0, 3))} highlight={v => v >= DINAMO_RATIO} max={max} line={DINAMO_RATIO}
                label={`Aylık doluluk; ${u.aboveMonths} ay yüzde ${Math.round(DINAMO_RATIO * 100)} üstünde`} />
            <p className="wr-lead">{u.aboveMonths
                ? <>{u.months.length} ayın <b>{u.aboveMonths}</b> tanesinde %{Math.round(DINAMO_RATIO * 100)} çizgisinin üstündeydin.</>
                : (() => { const best = u.months.reduce((a, b) => (b.ratio > a.ratio ? b : a)); return <>En dolu ayın <b>{MONTHS_TR[best.month]}</b> ({pctOf(best.ratio)}).</>; })()}
                {' '}Kapasite: AA, izinler ve arife yarım günleri.</p>
        </> });
    }
    slides.push({ id: 'peakday', theme: 7, body: <>
        <p className="wr-kicker">O gün neler oluyordu?</p>
        <h2 className="wr-display">{fmtDay(s.peakDay.date, true)}</h2>
        <p className="wr-lead">Yılın en dolu günü: <b>{fmtH(s.peakDay.hours)}</b>, {fmtNum(s.peakDay.issues)} farklı görev. Umarız akşamında güzel bir yemek vardı.</p>
    </> });
    if (clockMeaningful(s) && s.peakHour !== undefined) slides.push({ id: 'clock', theme: 1, body: <>
        <p className="wr-kicker">Biyolojik saatin</p>
        <h2 className="wr-title">Kayıtların en çok {String(s.peakHour).padStart(2, '0')}:00 sularında başlıyor.</h2>
        <Bars values={s.byHour} labels={s.byHour.map((_, h) => (h % 6 === 0 ? String(h).padStart(2, '0') : ''))} highlight={s.peakHour} label={`Saate göre kayıt sayısı; en yoğun saat ${s.peakHour}`} />
        <p className="wr-lead">
            {s.earliest && <>En erken: <b>{s.earliest.time}</b> ({fmtDay(s.earliest.date)}). </>}
            {s.latest && <>En geç: <b>{s.latest.time}</b> ({fmtDay(s.latest.date)}).</>}
        </p>
    </> });
    const h = s.habits;
    slides.push({ id: 'style', theme: 6, body: <>
        <p className="wr-kicker">Kayıt stilin</p>
        <p className="wr-huge"><CountUp value={h.piecesPerDay} digits={1} /></p>
        <p className="wr-title">parça / gün</p>
        <p className="wr-lead">
            {h.singleEntryDayShare >= 0.6 ? <>Günlerinin <b>{pctOf(h.singleEntryDayShare)}</b> kadarını tek kayıtla kapattın: bir gün, bir kalem.</>
                : h.piecesPerDay >= 2.5 ? <>Günü küçük parçalara bölüyorsun; kayıt başına ortalama <b>{fmtH(h.avgEntryHours)}</b>.</>
                : <>Kayıt başına ortalama <b>{fmtH(h.avgEntryHours)}</b>, günde {fmt1(h.tasksPerDay)} farklı görev.</>}
        </p>
        <ul className="wr-list">
            <li>İş günlerinin {pctOf(h.exactDayShare)} kadarı tam 8,0 saat</li>
            {h.minuteShare >= 0.05 ? <li>Kayıtlarının {pctOf(h.minuteShare)} kadarı dakika hassasiyetinde</li> : <li>Kayıtların hep yarım saatlik dilimlerde</li>}
            {h.longDayShare > 0 && <li>Günlerinin {pctOf(h.longDayShare)} kadarında 9 saati aştın</li>}
        </ul>
    </> });
    const t = s.timing;
    if (t) slides.push({ id: 'timing', theme: 5, body: <>
        <p className="wr-kicker">Ne zaman yazıyorsun?</p>
        <p className="wr-huge">{pctOf(t.sameDayShare)}</p>
        <p className="wr-title">kaydı işi yaptığın gün girdin.</p>
        <p className="wr-lead">
            {t.medianLagDays >= 1 ? <>Genelde <b>{fmt1(t.medianLagDays)} gün</b> sonra yazıyorsun. </> : <>Çoğunlukla sıcağı sıcağına. </>}
            Kayıtlarının <b>{pctOf(t.favoriteEntryWeekdayShare)}</b> kadarını {WEEKDAYS_TR[t.favoriteEntryWeekday]} günleri girdin.
        </p>
        <ul className="wr-list">
            {t.bulkRecord.count >= 3 && <li>Rekor: {fmtDay(t.bulkRecord.day)} günü tek seferde {fmtNum(t.bulkRecord.count)} kayıt</li>}
            {t.maxLag && <li>En eski kazı: {fmtDay(t.maxLag.date)} tarihli işi {fmtNum(t.maxLag.days)} gün sonra yazdın</li>}
            {t.advanceShare > 0 && <li>{pctOf(t.advanceShare)} kaydı iş yapılmadan önce girdin</li>}
        </ul>
        {t.source === 'updated' && <p className="wr-lead text-[13px]">Girildiği an Jira'dan gelmeyen kayıtlarda son düzenleme zamanı kullanıldı.</p>}
    </> });
    const sil = s.silence;
    if (sil.workdays >= 20) slides.push({ id: 'silence', theme: 8, body: sil.missingWorkdays ? <>
        <p className="wr-kicker">Sessiz günler</p>
        <p className="wr-huge"><CountUp value={sil.missingWorkdays} /></p>
        <p className="wr-title">iş günü Jira'ya hiç uğramadın.</p>
        <p className="wr-lead">{fmtNum(sil.workdays)} iş gününün {pctOf(sil.missingWorkdays / sil.workdays)} kadarı.
            {sil.longestGap && sil.longestGap.days > 1 && <> En uzun sessizlik <b>{fmtNum(sil.longestGap.days)} iş günü</b> ({fmtDay(sil.longestGap.start)} – {fmtDay(sil.longestGap.end)}).</>} İzin miydi, gizli görev mi?</p>
    </> : <>
        <p className="wr-kicker">Sessiz günler</p>
        <p className="wr-huge">0</p>
        <p className="wr-title">iş günü boş kaldı.</p>
        <p className="wr-lead">{fmtNum(sil.workdays)} iş gününün hepsinde Jira'da izin var. Kusursuz yoklama.</p>
    </> });
    slides.push({ id: 'notes', theme: 3, body: h.terseShare >= 0.7 ? <>
        <p className="wr-kicker">Not defterin</p>
        <p className="wr-huge">{pctOf(h.terseShare)}</p>
        <p className="wr-title">kaydın notsuz ya da {TERSE_WORDS} kelimeden kısa.</p>
        <p className="wr-lead">{h.commentRate > 0 ? <>Not yazdığında da ortalama {fmt1(h.avgCommentWords)} kelime. </> : null}Az söz, çok iş; kod zaten anlatıyor.</p>
    </> : <>
        <p className="wr-kicker">Not defterin</p>
        <p className="wr-huge">{pctOf(h.commentRate)}</p>
        <p className="wr-title">kaydına not düştün.</p>
        <p className="wr-lead">Notların ortalama <b>{fmtNum(h.avgCommentLength)} karakter</b>.{h.longestComment && <> En uzunu:</>}</p>
        {h.longestComment && <blockquote className="wr-quote">“{h.longestComment.text}”<span>{h.longestComment.issueKey} · {fmtDay(h.longestComment.date)}</span></blockquote>}
    </> });
    if (s.longestStreak.days >= 3) slides.push({ id: 'streak', theme: 2, body: <>
        <p className="wr-kicker">Seri</p>
        <p className="wr-huge"><CountUp value={s.longestStreak.days} /></p>
        <p className="wr-title">iş günü üst üste kayıt girdin.</p>
        <p className="wr-lead">{fmtDay(s.longestStreak.start)} – {fmtDay(s.longestStreak.end)}. Hafta sonları ve tatiller seriyi bozmadı; sen de bozmadın.</p>
    </> });
    if (s.loyal && s.loyal.spanDays >= 14) slides.push({ id: 'loyal', theme: 5, body: <>
        <p className="wr-kicker">Uzun soluklu ilişki</p>
        <div className="wr-spot">{key(s.loyal.key, s.loyal.title)}</div>
        <h2 className="wr-title">{s.loyal.title}</h2>
        <p className="wr-lead"><b>{fmtNum(s.loyal.spanDays)} gün</b> boyunca, {fmtNum(s.loyal.months)} farklı ayda bu göreve geri döndün. Bazı şarkılar hiç bitmez.</p>
    </> });
    if (s.offDays.weekend + s.offDays.holiday > 0) slides.push({ id: 'offdays', theme: 7, body: <>
        <p className="wr-kicker">Gizli mesai</p>
        <h2 className="wr-title">{s.offDays.weekend > 0 && <>{fmtNum(s.offDays.weekend)} hafta sonu günü</>}{s.offDays.weekend > 0 && s.offDays.holiday > 0 && ' ve '}{s.offDays.holiday > 0 && <>{fmtNum(s.offDays.holiday)} resmî tatil</>} kayıt girdin.</h2>
        {s.offDays.holidayDates.length > 0 && <p className="wr-lead">Tatil günlerin: {s.offDays.holidayDates.slice(0, 4).map(d => fmtDay(d)).join(', ')}.</p>}
        <p className="wr-lead">Teşekkürler. Şimdi biraz dinlen.</p>
    </> });
    if (s.words.length) slides.push({ id: 'words', theme: 3, body: <>
        <p className="wr-kicker">Yılın kelimesi</p>
        <p className="wr-word">“{s.words[0].word}”</p>
        <p className="wr-lead">Çalışma notlarında {fmtNum(s.words[0].count)} kez geçti.{s.words.length > 1 && <> Ardından: {s.words.slice(1).map(w => w.word).join(', ')}.</>}</p>
    </> });
    if (s.duet) slides.push({ id: 'duet', theme: 4, body: <>
        <p className="wr-kicker">En sık düet</p>
        <h2 className="wr-display">{s.duet.name}</h2>
        <p className="wr-lead">{fmtNum(s.duet.sharedIssues)} görevde birlikte çaldınız; ortak sahnede en az {fmtH(s.duet.sharedHours)}.</p>
    </> });
    if (s.topFan) slides.push({ id: 'fan', theme: 6, body: <>
        <p className="wr-kicker">En büyük hayran</p>
        <p className="wr-huge"><CountUp value={s.topFan.count} /></p>
        <p className="wr-title">görevde en çok emeği sen verdin.</p>
        <div className="wr-spot">{key(s.topFan.example.key, s.topFan.example.title)}</div>
        <p className="wr-lead">Örneğin “{s.topFan.example.title}”: {fmtH(s.topFan.example.hours)}. Ekipte kimse bu kadar dinlemedi.</p>
    </> });
    if (s.topPercent) slides.push({ id: 'rank', theme: 8, body: <>
        <p className="wr-kicker">{fmtNum(s.teamSize)} kişilik ekipte</p>
        <p className="wr-huge">ilk %{s.topPercent}</p>
        <p className="wr-title">içindesin.</p>
        <p className="wr-lead">Toplam saatte ekibin en sadık dinleyicilerinden birisin.</p>
    </> });
    slides.push({ id: 'marathon', theme: 2, body: <>
        <p className="wr-kicker">Maraton seansı</p>
        <h2 className="wr-title">Tek kayıtta {fmtH(s.longestEntry.hours)}</h2>
        <div className="wr-spot">{key(s.longestEntry.issueKey, s.longestEntry.issueKey)}</div>
        <p className="wr-lead">{fmtDay(s.longestEntry.date, true)}. Kahve molası verdin mi?</p>
    </> });
    slides.push({ id: 'bookends', theme: 5, body: <>
        <p className="wr-kicker">Açılış ve kapanış</p>
        <p className="wr-lead">{yearDative(s.year)} {fmtDay(s.first.date)} günü bununla başladın:</p>
        <div className="wr-spot">{key(s.first.issueKey, s.first.title)}<span className="wr-spot-title">{s.first.title}</span></div>
        <p className="wr-lead">Son kaydın {fmtDay(s.last.date)}:</p>
        <div className="wr-spot">{key(s.last.issueKey, s.last.title)}<span className="wr-spot-title">{s.last.title}</span></div>
    </> });
    slides.push({ id: 'jokes', theme: 2, body: <>
        <p className="wr-kicker">Görevlerle aranızda</p>
        <h2 className="wr-display">Kısa kısa</h2>
        <ul className="wr-list">{taskJokes(s).map(j => <li key={j}>{j}</li>)}</ul>
    </> });
    if (s.awards.length) slides.push({ id: 'awards', theme: 6, body: <>
        <p className="wr-kicker">Yılın ödülleri</p>
        <h2 className="wr-display">{s.awards.length === 1 ? 'Bir ödülün var.' : `${s.awards.length} ödül kazandın.`}</h2>
        <ul className="wr-awards">{s.awards.map(a => <li key={a.id}><span aria-hidden="true">{a.emoji}</span><div><b>{a.title}</b><p>{a.reason}</p></div></li>)}</ul>
    </> });
    slides.push({ id: 'persona', theme: PERSONA_THEME[s.persona.id], body: <>
        <p className="wr-kicker">{s.year} personan</p>
        <p className="wr-emoji" aria-hidden="true">{s.persona.emoji}</p>
        <h2 className="wr-display">{s.persona.title}</h2>
        <p className="wr-lead">{s.persona.reason}</p>
        {s.badges.length > 0 && <div className="wr-badges">{s.badges.map(b => <span key={b.id} title={b.reason}>{b.emoji} {b.title}</span>)}</div>}
    </> });
    slides.push({ id: 'card', theme: PERSONA_THEME[s.persona.id], body: <SummaryCard s={s} name={name} /> });
    return slides;
};

const SummaryCard: React.FC<{ s: WrappedSummary; name: string }> = ({ s, name }) => (
    <div className="wr-card">
        <div className="flex items-center justify-between gap-3"><span className="wr-kicker !m-0">{s.year} Wrapped</span><span className="text-[28px]" aria-hidden="true">{s.persona.emoji}</span></div>
        <p className="wr-card-name">{name}</p>
        <p className="wr-card-persona">{s.persona.title}{s.awards.length > 0 && <> · {s.awards.map(a => a.emoji).join(' ')}</>}</p>
        <dl className="wr-card-grid">
            <div><dt>Toplam</dt><dd>{fmtH(s.totalHours)}</dd></div>
            <div><dt>Görev</dt><dd>{fmtNum(s.distinctIssues)}</dd></div>
            <div><dt>En yoğun ay</dt><dd>{MONTHS_TR[s.peakMonth]}</dd></div>
            <div><dt>En uzun seri</dt><dd>{fmtNum(s.longestStreak.days)} gün</dd></div>
        </dl>
        <p className="wr-card-sub">Yılın görevleri</p>
        <ol className="wr-card-list">{s.topIssues.slice(0, 5).map(i => <li key={i.key}><b>{i.key}</b> {i.title}</li>)}</ol>
    </div>
);

const SLIDE_MS = 7000;

const WrappedStory: React.FC<{ slides: Slide[]; name: string; song: YearSong; onClose: () => void }> = ({ slides, name, song, onClose }) => {
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const [held, setHeld] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const last = slides.length - 1;
    const go = (to: number) => setIndex(Math.max(0, Math.min(last, to)));
    // Şarkı, şarkı slaytı açılınca başlar ve sunumun sonuna dek çalar: son slayt süresini doldurunca
    // kısılarak biter. Şarkı slaytının gerisine dönülünce ya da hikâye kapanınca durur.
    const songIndex = slides.findIndex(x => x.id === 'song');
    const prevIndex = useRef(-1);
    /** Sunum bitti, şarkı kısıldı: geri dönülürse şarkı yeniden başlar */
    const [ended, setEnded] = useState(false);
    useEffect(() => {
        const prev = prevIndex.current;
        prevIndex.current = index;
        if (songIndex < 0) return;
        if (index >= songIndex && (prev < songIndex || (ended && index < last))) { setEnded(false); void playSong(song, true); }
        else if (index < songIndex && prev >= songIndex) { setEnded(false); stopSong(); }
    }, [index, songIndex, song]); // eslint-disable-line react-hooks/exhaustive-deps
    const songOn = songIndex >= 0 && index >= songIndex;
    useEffect(() => {
        if (!songOn || index !== last || paused || ended) return;
        const t = window.setTimeout(() => { fadeOutSong(2); setEnded(true); }, slides[last]?.ms || SLIDE_MS);
        return () => window.clearTimeout(t);
    }, [songOn, index, last, paused, ended]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        const back = document.activeElement as HTMLElement | null;
        ref.current?.focus();
        return () => back?.focus?.();
    }, []);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowRight') setIndex(i => Math.min(last, i + 1));
            else if (e.key === 'ArrowLeft') setIndex(i => Math.max(0, i - 1));
            else if (e.key === ' ' && e.target === ref.current) { e.preventDefault(); setPaused(p => !p); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [last, onClose]);
    const running = !paused && !held && index < last;
    useEffect(() => {
        if (!running) return;
        const t = window.setTimeout(() => setIndex(i => Math.min(last, i + 1)), slides[index]?.ms || SLIDE_MS);
        return () => window.clearTimeout(t);
    }, [running, index, last, slides]);
    // Hikâye kapanınca çalan şarkı da durur
    useEffect(() => () => stopSong(), []);

    const slide = slides[index];
    const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
        if ((e.target as HTMLElement).closest('a,button')) return;
        const box = e.currentTarget.getBoundingClientRect();
        go(e.clientX - box.left < box.width / 3 ? index - 1 : index + 1);
    };
    return (
        <div className="wr-overlay fixed inset-0 z-[85] flex items-center justify-center" onClick={onClose}>
            <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-roledescription="hikâye" aria-label={`${name} · Wrapped`}
                className={`wr-story wr-theme-${slide.theme}`} onClick={e => e.stopPropagation()}>
                <WrappedDeco key={slide.id} variant={index % 5} />
                <div className="wr-progress" aria-hidden="true">
                    {slides.map((s, i) => <span key={s.id} className={i < index ? 'is-done' : i === index ? `is-now ${running ? 'is-running' : ''}` : ''}><i style={i === index ? { animationDuration: `${s.ms || SLIDE_MS}ms` } : undefined} key={`${i}-${index}`} /></span>)}
                </div>
                <div className="wr-top-bar">
                    <span className="wr-who">{name}</span>
                    <span className="flex items-center gap-1">
                        <button type="button" className="wr-icon" aria-label={paused ? 'Oynat' : 'Duraklat'} onClick={() => setPaused(p => !p)}><Icon name={paused ? 'play' : 'stop'} size={18} /></button>
                        <button type="button" className="wr-icon" aria-label="Kapat" onClick={onClose}><Icon name="x" size={20} /></button>
                    </span>
                </div>
                <div className="wr-stage" onClick={onTap} onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)}>
                    <div key={slide.id} className="wr-slide" aria-live="polite">{slide.body}</div>
                </div>
                <div className="wr-nav">
                    <button type="button" className="wr-icon" aria-label="Önceki" disabled={index === 0} onClick={() => go(index - 1)}><Icon name="chevronLeft" size={22} /></button>
                    {songOn && !ended
                        ? <span className="wr-now" title={`${index + 1} / ${slides.length}`}><Equalizer /><span>{song.title}{song.artist ? ` — ${song.artist}` : ''}</span></span>
                        : <span className="wr-count m-tabular">{index + 1} / {slides.length}</span>}
                    {index < last
                        ? <button type="button" className="wr-icon" aria-label="Sonraki" onClick={() => go(index + 1)}><Icon name="chevronRight" size={22} /></button>
                        : <button type="button" className="wr-icon" aria-label="Baştan oynat" onClick={() => go(0)}><Icon name="refresh" size={18} /></button>}
                </div>
            </div>
        </div>
    );
};

/** Sunum videosu için slaytın çizildiği boyut: masaüstündeki hikâye kutusuyla aynı */
const EXPORT_W = 440, EXPORT_H = 820;
const nextPaint = () => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/**
 * Sunum videosunun kareleri: slaytlar ekran dışında, hikâyedeki görünümüyle (denetimler ve
 * giriş animasyonları olmadan) sırayla çizilir ve görüntüleri alınır (html-to-image).
 * İlerleme çubuğunun yeri de kaydedilir; çubuğu ve şarkı etiketini video çizer.
 */
const StoryExportStage: React.FC<{ slides: Slide[]; name: string; signal: AbortSignal; onProgress: (done: number, total: number) => void; onDone: (frames: PresentationFrame[]) => void; onError: (e: unknown) => void }> = ({ slides, name, signal, onProgress, onDone, onError }) => {
    const [index, setIndex] = useState(0);
    const ref = useRef<HTMLDivElement>(null);
    const frames = useRef<PresentationFrame[]>([]);
    const fontCss = useRef<Promise<string>>();
    useEffect(() => {
        let alive = true;
        (async () => {
            if (document.fonts?.ready) await document.fonts.ready;
            await nextPaint();
            const el = ref.current;
            if (!alive || !el) return;
            if (signal.aborted) throw new DOMException('İptal edildi', 'AbortError');
            fontCss.current ??= getFontEmbedCSS(el).catch(() => '');
            const sx = PRESENTATION_W / EXPORT_W, sy = PRESENTATION_H / EXPORT_H;
            const image = await toCanvas(el, { pixelRatio: sx, fontEmbedCSS: await fontCss.current, skipAutoScale: true });
            const style = getComputedStyle(el);
            const box = el.getBoundingClientRect();
            const bar = el.querySelectorAll('.wr-progress span')[index]?.getBoundingClientRect();
            frames.current[index] = {
                image, ms: slides[index].ms || SLIDE_MS, ink: style.color, bg: style.backgroundColor,
                ...(bar ? { bar: { x: (bar.left - box.left) * sx, y: (bar.top - box.top) * sy, w: bar.width * sx, h: Math.max(4, bar.height * sy) } } : {}),
            };
            if (!alive) return;
            onProgress(index + 1, slides.length);
            if (index < slides.length - 1) setIndex(index + 1); else onDone(frames.current);
        })().catch(e => { if (alive) onError(e); });
        return () => { alive = false; };
    }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
    const slide = slides[index];
    return (
        <StillFrame.Provider value={true}><div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
            <div ref={ref} className={`wr-story wr-theme-${slide.theme} is-exporting`} style={{ width: EXPORT_W, height: EXPORT_H }}>
                <WrappedDeco key={slide.id} variant={index % 5} />
                <div className="wr-progress">{slides.map((s, i) => <span key={s.id} className={i < index ? 'is-done' : ''}><i /></span>)}</div>
                {/* Denetimlerin yeri boş kalır: yerleşim uygulamadaki hikâyeyle aynı */}
                <div className="wr-top-bar"><span className="wr-who">{name}</span><span className="wr-icon" style={{ visibility: 'hidden' }} /></div>
                <div className="wr-stage"><div className="wr-slide">{slide.body}</div></div>
                <div className="wr-nav"><span className="wr-icon" style={{ visibility: 'hidden' }} /></div>
            </div>
        </div></StillFrame.Provider>
    );
};

const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode }> = ({ label, value, hint }) => (
    <div className="m-surface rounded-2xl p-4 flex flex-col gap-1 min-w-0">
        <span className="text-[13px] font-semibold m-text-3">{label}</span>
        <span className="text-[24px] font-bold m-text leading-tight">{value}</span>
        {hint && <span className="text-[13px] m-text-3">{hint}</span>}
    </div>
);

const ModernWrapped: React.FC<Props> = ({ projects, people, identity, onOpenTask, leaves, wrappedSongs, wrappedSlides, personalWorkspace }) => {
    const zone = getWorklogTimeZone();
    const today = jiraLocalDay(Date.now(), zone)!;
    const thisYear = Number(today.slice(0, 4));
    const [year, setYear] = useState(thisYear);
    const [projectId, setProjectId] = useState('');
    const [refresh, setRefresh] = useState(0);
    const [sample, setSample] = useState(false);
    const [picked, setPicked] = useState<string>();
    const [story, setStory] = useState(false);
    const [copied, setCopied] = useState(false);

    const linked = projects.filter(p => projectJiraKey(p));
    const scope = projectId ? projects.filter(p => p.id === projectId) : projects;
    const data = useWrappedWorklogs({ projects: scope, year, today, timeZone: zone, identity, people, refresh });
    const sampleRows = useMemo(() => (sample ? sampleWrappedRows(scope, people, year, today) : []), [sample, scope.map(p => p.id).join(), people, year, today]); // eslint-disable-line react-hooks/exhaustive-deps
    const rows: WrappedRow[] = sample ? sampleRows : data.status === 'ready' ? data.rows : [];

    const tasks = useMemo(() => {
        const map = new Map<string, WrappedTaskInfo>();
        projects.forEach(p => p.tasks.forEach(t => {
            const key = t.jiraId?.trim().toUpperCase();
            // Tür: uygulamadaki kayıt türü; "Diğer" ise Jira'daki tür adı (Sub-task, Change Request …)
            const genre = t.issueType && t.issueType !== 'other' ? ISSUE_TYPE_LABELS[t.issueType] : t.jiraIssueType || (t.issueType && ISSUE_TYPE_LABELS[t.issueType]) || undefined;
            if (key && !map.has(key)) map.set(key, { projectId: p.id, taskId: t.id, name: t.name, issueType: genre, components: t.components, labels: t.labels, priority: t.priority });
        }));
        return map;
    }, [projects]);

    const options = useMemo(() => wrappedPeople(rows, people), [rows, people]);
    const mine = options.find(o => o.person?.id === identity.personId);
    const current: WrappedPersonOption | undefined = options.find(o => o.key === picked) || mine || options[0];
    // Sessiz günler bugüne (geçmiş yıllarda yıl sonuna) kadar sayılır
    const periodEnd = year === thisYear ? today : `${year}-12-31`;
    const personas = useMemo(() => {
        const team = assignPersonas(rows, { year, timeZone: zone, tasks, today: periodEnd });
        return new Map(options.map(o => [o.key, team.get(o.key)?.persona]));
    }, [options, rows, year, zone, tasks, periodEnd]);
    /** Kişinin günlük kapasitesi: zaman çizelgesiyle aynı (AA, izin, arife); havuzda yoksa iş günü 8 saat */
    const capacityOf = useMemo(() => (person?: Person) => person ? (day: string) => {
        const date = isIsoDay(day) ? parseIsoDay(day)! : new Date(`${day}T00:00:00`);
        return isWorkday(date) ? HOURS_PER_DAY * (isHalfDay(date) ? 0.5 : 1) * effectiveCapacity(person, leaves, date.getFullYear(), date.getMonth() + 1) : 0;
    } : undefined, [leaves]);
    const wrapOf = (o: WrappedPersonOption) => computeWrapped(rows.filter(r => wrappedPersonKey(r) === o.key),
        { year, timeZone: zone, tasks, allRows: rows, personKey: o.key, today: periodEnd, capacity: capacityOf(o.person) });
    const summary = useMemo(() => current && wrapOf(current), [current, rows, year, zone, tasks, periodEnd, capacityOf]); // eslint-disable-line react-hooks/exhaustive-deps
    // Kişi listesinde ödül simgeleri (Dinamo, Hızlı Başlangıç …)
    const awardsOf = useMemo(() => new Map(options.map(o => [o.key, wrapOf(o)?.awards || []])), [options, rows, year, zone, tasks, periodEnd, capacityOf]); // eslint-disable-line react-hooks/exhaustive-deps
    const team = useMemo(() => (options.length > 1 ? computeWrapped(rows, { year, timeZone: zone, tasks }) : null), [options.length, rows, year, zone, tasks]);

    const firstName = current?.person?.firstName || current?.name.split(' ')[0] || '';
    const openInfo = (info: WrappedTaskInfo) => { setStory(false); onOpenTask(info.projectId, info.taskId); };
    const song = useMemo(() => (summary ? songForPerson(summary, wrappedSongs, current?.person?.id) : undefined), [summary, wrappedSongs, current]);
    const slides = useMemo(() => {
        if (!summary || !current || !song) return [];
        const vars = slideVars(summary, current.name, firstName);
        return arrangeSlides(buildSlides(summary, current.name, firstName, tasks, openInfo, song), wrappedSlides, (c): Slide => ({
            id: CUSTOM_PREFIX + c.id, theme: c.theme,
            body: <>
                {c.kicker && <p className="wr-kicker">{fillTemplate(c.kicker, vars)}</p>}
                {c.emoji && <p className="wr-emoji" aria-hidden="true">{c.emoji}</p>}
                <h2 className="wr-display">{fillTemplate(c.title, vars)}</h2>
                {c.text && <p className="wr-lead">{fillTemplate(c.text, vars)}</p>}
            </>,
        }));
    }, [summary, current, firstName, tasks, song, wrappedSlides]); // eslint-disable-line react-hooks/exhaustive-deps

    /** Video hazırlığı: önce slaytların görüntüsü, sonra gerçek zamanlı kayıt */
    const [videoJob, setVideoJob] = useState<{ step: 'frames' | 'record'; p: number }>();
    const [video, setVideo] = useState<{ url: string; file: File }>();
    const [videoError, setVideoError] = useState('');
    useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);
    const [capture, setCapture] = useState<{ signal: AbortSignal; resolve: (f: PresentationFrame[]) => void; reject: (e: unknown) => void }>();
    const abortVideo = useRef<AbortController>();
    useEffect(() => () => abortVideo.current?.abort(), []);
    const closeStory = () => setStory(false);
    const presentationSeconds = Math.round(slides.reduce((t, x) => t + (x.ms || SLIDE_MS), 0) / 1000);
    // Sunum videosu: bütün slaytlar uygulamadaki sırası ve süresiyle; şarkı, şarkı slaytından videonun sonuna dek
    const exportVideo = async () => {
        if (!summary || !current || !song || videoJob) return;
        const base = `Wrapped-${summary.year}-${current.name.replace(/[^\p{L}\p{N}]+/gu, '-')}`;
        setVideoError('');
        const Ctx = audioContextCtor();
        if (!videoSupported() || !Ctx) {
            const theme = SHARE_THEMES[PERSONA_THEME[summary.persona.id]] || SHARE_THEMES[0];
            await downloadShareCard(shareCardContent(summary, current.name, song), theme, `${base}.png`).catch(() => undefined);
            setVideoError('Bu tarayıcı video kaydedemiyor; kartın görseli (PNG) indirildi. Video için Chrome, Edge ya da Firefox kullanın.');
            return;
        }
        // Ses bağlamı tıklamayla açılır: tarayıcı sonradan açılanı susturabilir
        const audio = new Ctx();
        void audio.resume().catch(() => undefined);
        const ac = new AbortController();
        abortVideo.current = ac;
        stopSong();
        setStory(false);
        let shown = -1;
        const progress = (step: 'frames' | 'record', p: number) => {
            const pct = Math.floor(p * 100);
            if (pct !== shown) { shown = pct; setVideoJob({ step, p }); }
        };
        try {
            const custom = getSongSound(song);
            progress('frames', 0);
            const frames = await new Promise<PresentationFrame[]>((resolve, reject) => setCapture({ signal: ac.signal, resolve, reject }));
            setCapture(undefined);
            shown = -1;
            progress('record', 0);
            const { blob, ext } = await recordPresentationVideo({
                frames, songIndex: slides.findIndex(x => x.id === 'song'),
                song: { sound: song.sound, custom: await custom },
                songLabel: song.managed && song.artist === 'Yöneticinin seçimi' ? song.title : `${song.title} — ${song.artist}`,
                audio, signal: ac.signal, onProgress: p => progress('record', p),
            });
            setVideo({ url: URL.createObjectURL(blob), file: new File([blob], `${base}.${ext}`, { type: blob.type }) });
        } catch (e) {
            if ((e as Error)?.name !== 'AbortError') {
                console.warn('Wrapped videosu üretilemedi', e);
                setVideoError(`Video üretilemedi: ${e instanceof Error ? e.message : String(e)}`);
            }
        } finally {
            setCapture(undefined);
            setVideoJob(undefined);
            if (abortVideo.current === ac) abortVideo.current = undefined;
            if (audio.state !== 'closed') void audio.close().catch(() => undefined);
        }
    };
    const shareVideo = async () => {
        if (!video) return;
        try { await navigator.share({ files: [video.file], title: video.file.name }); } catch { /* vazgeçildi */ }
    };
    const canShare = !!video && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [video.file] });
    // Bağlantıyla paylaşım: içerik bağlantının içinde; açan kişi yalnız kartı görür, uygulamaya geçemez
    const shareBase = personalWorkspace && publicWrappedSharingEnabled() ? shareBaseUrl() : undefined;
    const [shareOpen, setShareOpen] = useState(false);
    const [shareTasks, setShareTasks] = useState(false);
    const [shareLink, setShareLink] = useState('');
    const [linkCopied, setLinkCopied] = useState(false);
    useEffect(() => {
        if (!shareBase || !shareOpen || !summary || !current || !song) return;
        let alive = true;
        setShareLink('');
        void buildShareLink(sharePayloadFor(shareCardContent(summary, current.name, song), PERSONA_THEME[summary.persona.id] || 0, song.sound, shareTasks), shareBase)
            .then(l => { if (alive) setShareLink(l); }).catch(() => { if (alive) setShareLink(''); });
        return () => { alive = false; };
    }, [shareBase, shareOpen, shareTasks, summary, current, song]);
    // Paylaşım ve video pencereleri kalıcı: odak içeride döner, Esc kapatır (UI-ERS-01)
    const shareRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLDivElement>(null);
    useModalFocus(shareRef, () => setShareOpen(false), !!(shareBase && shareOpen && summary));
    useModalFocus(videoRef, () => setVideo(undefined), !!video);
    const copyLink = async () => {
        if (!shareBase || !shareLink) return;
        try { await navigator.clipboard.writeText(shareLink); setLinkCopied(true); window.setTimeout(() => setLinkCopied(false), 2000); } catch { /* pano izni yok: alan seçili kalır */ }
    };
    const canShareLink = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    const shareViaSystem = async () => {
        if (!shareBase || !shareLink || !summary) return;
        try { await navigator.share({ title: `${summary.year} Wrapped`, url: shareLink }); } catch { /* vazgeçildi */ }
    };
    const copySummary = async () => {
        if (!summary || !current) return;
        const text = [
            `${summary.year} Wrapped · ${current.name} ${summary.persona.emoji} ${summary.persona.title}`,
            `${fmtH(summary.totalHours)} · ${fmtNum(summary.distinctIssues)} görev · ${fmtNum(summary.activeDays)} gün · en uzun seri ${fmtNum(summary.longestStreak.days)} gün`,
            `Yılın görevi: ${summary.topIssues[0].key} ${summary.topIssues[0].title} (${fmtH(summary.topIssues[0].hours)})`,
            `En yoğun ay: ${MONTHS_TR[summary.peakMonth]} · favori gün: ${WEEKDAYS_TR[summary.favoriteWeekday]}`,
        ].join('\n');
        try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* pano izni yok */ }
    };

    const loading = !sample && data.status === 'loading';
    const notice = !sample && data.status === 'ready' ? data.notice : undefined;
    const theme = summary ? PERSONA_THEME[summary.persona.id] : 0;

    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-[70ch]">
                    <h1 className="m-0 text-[34px] leading-tight font-bold tracking-[-0.02em] m-text">Wrapped <span className="wr-year-ink">{year}</span></h1>
                    <p className="m-0 mt-1 text-[15px] m-text-3">Yılın Jira çalışma kayıtlarından kişisel yıl özeti: en çok çalışılan görevler, ritim, persona ve sürprizler.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1">
                        <button type="button" className="m-icon-btn" aria-label="Önceki yıl" onClick={() => setYear(y => y - 1)}><Icon name="chevronLeft" /></button>
                        <span className="min-w-[56px] text-center text-[17px] font-semibold m-text m-tabular">{year}</span>
                        <button type="button" className="m-icon-btn" aria-label="Sonraki yıl" disabled={year >= thisYear} onClick={() => setYear(y => y + 1)}><Icon name="chevronRight" /></button>
                    </span>
                    {projects.length > 1 && <select className="m-pill" aria-label="Wrapped projesi" value={projectId} onChange={e => { setProjectId(e.target.value); setPicked(undefined); }}>
                        <option value="">Tüm projeler</option>
                        {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>}
                    {sample
                        ? <button type="button" className="m-btn m-btn-gray" onClick={() => { setSample(false); setPicked(undefined); }}>Örnek veriyi kapat</button>
                        : <button type="button" className="m-btn m-btn-gray" disabled={loading} onClick={() => setRefresh(r => r + 1)}>Jira'dan yenile</button>}
                </div>
            </header>

            {sample && <p className="m-0 text-sm m-ink-warn" role="status">Örnek veri gösteriliyor: kişiler ve görevler gerçek, saatler uydurma. Hiçbir yere kaydedilmez.</p>}
            {notice && <p className="m-0 text-sm m-text-3" role="status">{notice}</p>}

            {loading ? (
                <section className="m-surface rounded-2xl p-5 flex flex-col gap-3" aria-busy="true">
                    <p className="m-0 text-[15px] m-text" role="status">{year} yılının çalışma kayıtları toplanıyor{data.total ? ` · ${data.done}/${data.total} dönem` : '…'}</p>
                    <div className="rounded-full h-2 m-fill overflow-hidden" aria-hidden="true">
                        <div className="h-full rounded-full wr-loading-bar" style={{ width: data.total ? `${(data.done / data.total) * 100}%` : '15%' }} />
                    </div>
                </section>
            ) : !rows.length ? (
                <section className="m-surface rounded-2xl p-6 flex flex-col items-start gap-3">
                    <h2 className="m-0 text-[20px] font-bold m-text">{year} için görebileceğiniz çalışma kaydı yok</h2>
                    <p className="m-0 text-[15px] m-text-3 max-w-[60ch]">
                        {linked.length ? 'Wrapped, projelerin Jira worklog kayıtlarından hesaplanır. Kayıt girildikçe burada görünür.' : 'Projelere Jira projesi bağlandığında (Proje › Ayarlar › Jira) Wrapped kayıtlardan hesaplanır.'}
                        {' '}Ekranın nasıl görüneceğini örnek veriyle deneyebilirsiniz.
                    </p>
                    <button type="button" className="m-btn m-btn-primary" onClick={() => setSample(true)}><Icon name="sparkles" size={18} /> Örnek veriyle önizle</button>
                </section>
            ) : (
                <>
                    {options.length > 1 && (
                        <section className="m-surface rounded-2xl p-5 flex flex-col gap-3" aria-labelledby="wr-people">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <h2 id="wr-people" className="m-0 text-[17px] font-semibold m-text">Kimin yılına bakalım?</h2>
                                {team && <span className="text-[14px] m-text-3">Ekip: {fmtNum(options.length)} kişi · {fmtH(team.totalHours)} · {fmtNum(team.distinctIssues)} görev · en yoğun ay {MONTHS_TR[team.peakMonth]}</span>}
                            </div>
                            <div className="wr-people" role="radiogroup" aria-label="Kişi">
                                {options.map(o => {
                                    const persona = personas.get(o.key);
                                    const awards = awardsOf.get(o.key) || [];
                                    const on = o.key === current?.key;
                                    return (
                                        <button key={o.key} type="button" role="radio" aria-checked={on} className={`wr-person ${on ? 'is-on' : ''}`} onClick={() => setPicked(o.key)} title={persona ? `${persona.title}: ${persona.reason}` : undefined}>
                                            <span className="wr-person-emoji" aria-hidden="true">{persona?.emoji || '🎧'}</span>
                                            <span className="min-w-0 flex flex-col text-left">
                                                <span className="truncate font-semibold">{o.name}{o.person?.id === identity.personId && ' (siz)'}{awards.length > 0 && <span className="ml-1.5" title={awards.map(a => a.title).join(', ')} aria-label={`Ödüller: ${awards.map(a => a.title).join(', ')}`}>{awards.map(a => a.emoji).join('')}</span>}</span>
                                                <span className="text-[13px] m-text-3 truncate">{fmtH(o.hours)}{persona && ` · ${persona.title}`}</span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                    )}

                    {summary && current && <>
                        <section className={`wr-hero wr-theme-${theme}`} aria-label={`${current.name} ${summary.year} özeti`}>
                            <WrappedDeco variant="hero" />
                            <div className="flex flex-col gap-2 min-w-0">
                                <span className="wr-kicker">{summary.year} Wrapped · {current.name}</span>
                                <h2 className="wr-display !m-0"><span aria-hidden="true">{summary.persona.emoji}</span> {summary.persona.title}</h2>
                                <p className="wr-lead !m-0">{summary.persona.reason}</p>
                                {summary.awards.length > 0 && <div className="wr-badges mt-1">{summary.awards.map(a => <span key={a.id} title={a.reason}>{a.emoji} {a.title}</span>)}</div>}
                                <div className="flex flex-wrap gap-2 mt-2">
                                    <button type="button" className="wr-play" onClick={() => setStory(true)}><Icon name="play" size={18} /> Hikâyeyi oynat</button>
                                    <button type="button" className="wr-ghost" onClick={() => void copySummary()}><Icon name="copy" size={16} /> {copied ? 'Kopyalandı' : 'Özeti kopyala'}</button>
                                    {shareBase && <button type="button" className="wr-ghost" onClick={() => { setShareLink(''); setShareOpen(true); }} title="Yalnız kartı gösteren bağlantı; açan kişi uygulamaya giremez">
                                        <Icon name="send" size={16} /> Bağlantıyla paylaş
                                    </button>}
                                    <button type="button" className="wr-ghost" onClick={() => void exportVideo()} disabled={!!videoJob} aria-busy={!!videoJob}
                                        title={`Hikâyenin tamamı (${slides.length} slayt, ~${presentationSeconds} sn) uygulamadaki gibi videoya dökülür; şarkı, şarkı slaytından videonun sonuna dek çalar. Hazırlık videonun süresi kadar sürer.`}>
                                        <Icon name="download" size={16} /> {!videoJob ? 'Sunumu video olarak indir'
                                            : videoJob.step === 'frames' ? `Slaytlar hazırlanıyor… %${Math.round(videoJob.p * 100)}`
                                                : `Video kaydediliyor… %${Math.round(videoJob.p * 100)}`}
                                    </button>
                                    {videoJob && <button type="button" className="wr-ghost" onClick={() => abortVideo.current?.abort()}><Icon name="x" size={16} /> İptal</button>}
                                </div>
                                {videoJob?.step === 'record' && <p role="status" className="wr-lead !m-0 !text-[14px]">Video gerçek zamanlı kaydediliyor (~{presentationSeconds} sn). Bu sekme açık kalsın; arka plana alınırsa geçişler takılabilir.</p>}
                                {videoError && <p role="alert" className="wr-lead !m-0 !text-[14px] font-bold">{videoError}</p>}
                            </div>
                            <div className="wr-hero-num" aria-hidden="true"><CountUp value={Math.round(summary.totalHours)} /><small>saat</small></div>
                        </section>

                        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                            <Stat label="Toplam" value={fmtH(summary.totalHours)} hint={`≈ ${fmtNum(summary.totalHours / 8)} iş günü`} />
                            <Stat label="Farklı görev" value={fmtNum(summary.distinctIssues)} hint={summary.oneHitWonders ? `${fmtNum(summary.oneHitWonders)} tek seferlik hit` : 'Her göreve geri döndü'} />
                            <Stat label="En yoğun ay" value={MONTHS_TR[summary.peakMonth]} hint={`Favori gün: ${WEEKDAYS_TR[summary.favoriteWeekday]}`} />
                            <Stat label="En uzun seri" value={`${fmtNum(summary.longestStreak.days)} gün`} hint={summary.longestStreak.days ? `${fmtDay(summary.longestStreak.start)} – ${fmtDay(summary.longestStreak.end)}` : undefined} />
                            <Stat label="En dolu gün" value={fmtDay(summary.peakDay.date)} hint={`${fmtH(summary.peakDay.hours)} · ${summary.peakDay.issues} görev`} />
                            {summary.utilization && <Stat label={summary.newcomer ? 'Katılımdan bu yana doluluk' : 'Ocaktan bu yana doluluk'} value={pctOf(summary.utilization.ratio)} hint={`${summary.utilization.aboveMonths}/${summary.utilization.months.length} ay %${Math.round(DINAMO_RATIO * 100)} üstü`} />}
                            <Stat label="Kayıt stili" value={`${fmt1(summary.habits.piecesPerDay)} parça/gün`} hint={`Kayıt başına ${fmtH(summary.habits.avgEntryHours)}`} />
                            {summary.timing && <Stat label="Aynı gün giriş" value={pctOf(summary.timing.sameDayShare)} hint={summary.timing.medianLagDays >= 1 ? `Genelde ${fmt1(summary.timing.medianLagDays)} gün sonra` : `Favori giriş günü: ${WEEKDAYS_TR[summary.timing.favoriteEntryWeekday]}`} />}
                            {summary.silence.workdays >= 20 && <Stat label="Sessiz iş günü" value={fmtNum(summary.silence.missingWorkdays)} hint={summary.silence.longestGap && summary.silence.longestGap.days > 1 ? `En uzunu ${summary.silence.longestGap.days} iş günü` : 'Kayıtsız iş günü'} />}
                            {clockMeaningful(summary) && <Stat label="Biyolojik saat" value={`${String(summary.peakHour).padStart(2, '0')}:00`} hint={summary.latest ? `En geç ${summary.latest.time}` : undefined} />}
                            {summary.labels[0] && <Stat label="Yılın etiketi" value={<span className="text-[19px]">#{summary.labels[0].name}</span>} hint={summary.labelChampion[0] ? `«${summary.labelChampion[0].name}» etiketinde ekipte bir numara` : `${fmtNum(summary.distinctLabels)} farklı etiket`} />}
                            {summary.priorities.length > 0 && <Stat label="Blocker + High" value={pctOf(summary.highShare)} hint={summary.priorities[0].issues ? `${summary.priorities[0].issues} blocker kaydı` : 'Blocker yok'} />}
                            {summary.words[0] && <Stat label="Yılın kelimesi" value={`“${summary.words[0].word}”`} hint={`${summary.words[0].count} kez`} />}
                            {summary.duet && <Stat label="En sık düet" value={<span className="text-[19px]">{summary.duet.name}</span>} hint={`${summary.duet.sharedIssues} ortak görev`} />}
                            {summary.topFan && <Stat label="En büyük hayran" value={`${summary.topFan.count} görev`} hint="En çok emeği verdiği görevler" />}
                            {(summary.offDays.weekend + summary.offDays.holiday) > 0 && <Stat label="Gizli mesai" value={`${summary.offDays.weekend + summary.offDays.holiday} gün`} hint="Hafta sonu ve resmî tatil" />}
                        </div>

                        <section className="m-surface rounded-2xl p-5 flex flex-col gap-3" aria-labelledby="wr-top">
                            <h2 id="wr-top" className="m-0 text-[17px] font-semibold m-text">Yılın görevleri</h2>
                            <ol className="m-0 p-0 list-none flex flex-col">
                                {summary.topIssues.map((issue, i) => (
                                    <li key={issue.key} className={`flex items-center gap-3 py-2.5 ${i ? 'border-t m-sep' : ''}`}>
                                        <span className="w-6 text-center text-[17px] font-bold m-text-3 m-tabular">{i + 1}</span>
                                        <IssueKey issueKey={issue.key} title={issue.title} tasks={tasks} onOpen={info => onOpenTask(info.projectId, info.taskId)} />
                                        <span className="flex-1 min-w-0 truncate text-[15px] m-text">{issue.title}</span>
                                        <span className="hidden sm:block w-28 rounded-full h-1.5 m-fill" aria-hidden="true"><span className="block rounded-full h-full" style={{ width: `${issue.hours / summary.topIssues[0].hours * 100}%`, background: 'var(--m-accent)' }} /></span>
                                        <span className="text-[14px] font-semibold m-text m-tabular whitespace-nowrap">{fmtH(issue.hours)}</span>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    </>}
                </>
            )}

            {story && summary && current && song && <WrappedStory slides={slides} name={current.name} song={song} onClose={closeStory} />}
            {capture && current && <StoryExportStage slides={slides} name={current.name} signal={capture.signal}
                onProgress={(done, total) => setVideoJob({ step: 'frames', p: done / total })} onDone={capture.resolve} onError={capture.reject} />}
            {shareBase && shareOpen && summary && (
                <div ref={shareRef} className="fixed inset-0 z-[86] flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" aria-labelledby="wr-share-title" onClick={() => setShareOpen(false)}>
                    <div className="m-surface m-pop rounded-2xl p-5 flex flex-col gap-3 max-w-[480px] w-full" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between gap-2">
                            <h2 id="wr-share-title" className="m-0 text-[17px] font-semibold m-text">Bağlantıyla paylaş</h2>
                            <button type="button" className="m-btn m-btn-plain !min-h-[36px]" aria-label="Kapat" onClick={() => setShareOpen(false)}><Icon name="x" size={18} /></button>
                        </div>
                        <p className="m-0 text-[14px] m-text-2">Bağlantıyı açan kişi yalnız {summary.year} Wrapped kartını (animasyon ve kısa tonla) görür. Sayfadan uygulamaya geçilemez, giriş istenmez; Jira'daki ya da projedeki başka hiçbir bilgiye erişilemez.</p>
                        <label className="flex items-start gap-2 text-[14px] m-text cursor-pointer">
                            <input type="checkbox" className="mt-1" checked={shareTasks} onChange={e => setShareTasks(e.target.checked)} />
                            <span>Yılın görevlerini (kod ve ad) de göster<span className="block text-[13px] m-text-3">Kapalıyken görev kodları ve adları bağlantıya hiç yazılmaz.</span></span>
                        </label>
                        <input className="m-input w-full text-[13px]" readOnly value={shareLink || 'Bağlantı hazırlanıyor…'} aria-label="Paylaşım bağlantısı" onFocus={e => e.currentTarget.select()} />
                        <p className="m-0 text-[12px] m-text-3">Kartın bilgileri bağlantının içindedir; sunucuya kaydedilmez. Bağlantıyı kimle paylaşırsanız yalnız o görür, ama bağlantı iletilebilir ve geri alınamaz. Şarkı dosyası paylaşılmaz.</p>
                        <div className="flex flex-wrap gap-2 justify-end">
                            <a className={`m-btn m-btn-gray ${shareLink ? '' : 'pointer-events-none opacity-50'}`} href={shareLink || undefined} target="_blank" rel="noopener noreferrer"><Icon name="eye" size={16} />Önizle</a>
                            {canShareLink && <button type="button" className="m-btn m-btn-gray" disabled={!shareLink} onClick={() => void shareViaSystem()}><Icon name="send" size={16} />Paylaş</button>}
                            <button type="button" className="m-btn m-btn-primary" disabled={!shareLink} onClick={() => void copyLink()}><Icon name="copy" size={16} />{linkCopied ? 'Kopyalandı' : 'Bağlantıyı kopyala'}</button>
                        </div>
                    </div>
                </div>
            )}
            {video && (
                <div ref={videoRef} className="fixed inset-0 z-[86] flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" aria-label="Wrapped videosu" onClick={() => setVideo(undefined)}>
                    <div className="m-surface m-pop rounded-2xl p-4 flex flex-col gap-3 max-w-[420px] w-full" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="m-0 text-[17px] font-semibold m-text">Video hazır</h2>
                            <button type="button" className="m-btn m-btn-plain !min-h-[36px]" aria-label="Kapat" onClick={() => setVideo(undefined)}><Icon name="x" size={18} /></button>
                        </div>
                        <video src={video.url} controls autoPlay playsInline className="w-full rounded-xl bg-black" style={{ maxHeight: '60vh' }} />
                        <p className="m-0 text-[13px] m-text-3">{video.file.name} · {Math.round(video.file.size / 1024)} KB</p>
                        <div className="flex flex-wrap gap-2 justify-end">
                            {canShare && <button type="button" className="m-btn m-btn-gray" onClick={() => void shareVideo()}><Icon name="send" size={16} />Paylaş</button>}
                            <a className="m-btn m-btn-primary" href={video.url} download={video.file.name}><Icon name="download" size={16} />İndir</a>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ModernWrapped;
