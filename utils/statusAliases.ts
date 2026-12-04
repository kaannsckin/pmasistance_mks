/**
 * Durum eş adları — yaprak modül (sunucu da kullanır; çalışma zamanında başka
 * modüle bağlı değildir). Aynı durumun Türkçe Jira / ekip panosu adları
 * ("İncelemede", "Testte", "Devam Ediyor") ve yaygın Jira eş adları
 * ("Code Review", "In Test") yerleşik iş akışı anahtarına çevrilir. Böylece
 * Jira'da "In Review" ya da "İncelemede" olan kayıt bizde "İncelemede"
 * (IN REVIEW), "Testing" ya da "Testte" olan kayıt "Testte" (TESTING) olur.
 */

export const statusKeyOf = (name: string): string => name.trim().toUpperCase().replace(/\s+/g, ' ');

export const foldStatusName = (s: string): string =>
    s.toLocaleLowerCase('tr-TR').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/\s+/g, ' ').trim();

/** Katlanmış ad → yerleşik anahtar (yerleşik Türkçe adlar dahil) */
export const STATUS_ALIASES: ReadonlyMap<string, string> = new Map<string, string>([
    ['bekleyen', 'BACKLOG'], ['ertelendi', 'POSTPONED'],
    ['yapilacak', 'TO DO'], ['acik', 'OPEN'], ['yeniden acildi', 'REOPENED'],
    ['gelistirmede', 'IN PROGRESS'], ['devam ediyor', 'IN PROGRESS'], ['suren', 'IN PROGRESS'],
    ['analizde', 'ANALYSIS'],
    ['incelemede', 'IN REVIEW'], ['kod incelemede', 'IN REVIEW'], ['inceleme', 'IN REVIEW'], ['review', 'IN REVIEW'],
    ['code review', 'IN REVIEW'], ['in code review', 'IN REVIEW'], ['under review', 'IN REVIEW'],
    ['testte', 'TESTING'], ['test', 'TESTING'], ['in test', 'TESTING'], ['in testing', 'TESTING'], ['test ediliyor', 'TESTING'],
    ['engellendi', 'BLOCKED'],
    ['cozuldu', 'RESOLVED'], ['tamamlandi', 'DONE'], ['kapandi', 'CLOSED'], ['kapali', 'CLOSED'], ['reddedildi', 'REJECTED'],
]);

/** Adın eş adı olduğu yerleşik anahtar (yoksa undefined) */
export const statusAliasOf = (name: string): string | undefined => STATUS_ALIASES.get(foldStatusName(name));

/**
 * Durum başına değer tablosunda (ör. ilerleme yüzdeleri) adın değeri: önce
 * adın kendi anahtarı, yoksa eş adının anahtarı.
 */
export const valueForStatus = <V>(table: Record<string, V> | undefined, name: string | undefined): V | undefined => {
    if (!table || !name?.trim()) return undefined;
    const own = table[statusKeyOf(name)];
    if (own !== undefined) return own;
    const alias = statusAliasOf(name);
    return alias ? table[alias] : undefined;
};
