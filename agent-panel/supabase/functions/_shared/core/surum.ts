/**
 * Ajan Paneli modül sürümü (semver). Kilometre taşı yayımlanırken artar; geliştirme sırasında
 * bir sonraki sürümün `-dev` ön sürümüdür. Kural: docs/AJAN_PANELI_PLANI.md › Sürümleme.
 */
export const AJAN_PANELI_SURUMU = '0.1.0-dev';

/**
 * Bu kodun yazıldığı veritabanı şema sürümü: migration sayısıyla aynıdır, her migration
 * `private.set_schema_version(<sıra no>)` ile biter (agent-panel/yapi.test.ts denetler).
 */
export const AJAN_PANELI_SEMA_SURUMU = 3;

/**
 * Bu kodun çalışabildiği en eski sunucu şeması. Kod, sonradan eklenen bir yapıyı (tablo, sütun, fonksiyon)
 * kullanmaya başlayınca o yapıyı ekleyen migration'ın sıra numarasına çıkar.
 */
export const AJAN_PANELI_SEMA_MIN = 1;

export type SemaUyumu =
    | { durum: 'uyumlu'; sunucu: number }
    /** Sunucuya migration uygulanmalı */
    | { durum: 'sunucu-eski'; sunucu: number; gereken: number }
    /** Uygulama güncellenmeli: sunucu daha yeni bir istemci şeması istiyor */
    | { durum: 'uygulama-eski'; sunucu: number; gereken: number }
    | { durum: 'bilinmiyor' };

const pozitifTamSayi = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;

/**
 * Sunucunun `meta` satırına göre bu uygulamanın veri isteyip isteyemeyeceği. Üst sınırı sunucu bildirir
 * (`min_client_schema`): eklemeli migration'lardan sonra eski uygulamalar çalışmayı sürdürür. Sütunu olmayan
 * (şema 1) sunucu her istemciyi kabul eder.
 */
export const semaUyumu = (
    meta: unknown,
    uygulama: number = AJAN_PANELI_SEMA_SURUMU,
    enAz: number = AJAN_PANELI_SEMA_MIN,
): SemaUyumu => {
    if (typeof meta !== 'object' || meta === null) return { durum: 'bilinmiyor' };
    const satir = meta as { schema_version?: unknown; min_client_schema?: unknown };
    const sunucu = satir.schema_version;
    const istemciEnAz = satir.min_client_schema ?? 1;
    if (!pozitifTamSayi(sunucu) || !pozitifTamSayi(istemciEnAz)) return { durum: 'bilinmiyor' };
    if (sunucu < enAz) return { durum: 'sunucu-eski', sunucu, gereken: enAz };
    if (uygulama < istemciEnAz) return { durum: 'uygulama-eski', sunucu, gereken: istemciEnAz };
    return { durum: 'uyumlu', sunucu };
};
