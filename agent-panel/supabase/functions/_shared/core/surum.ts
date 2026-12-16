/**
 * Ajan Paneli modül sürümü (semver). Kilometre taşı yayımlanırken artar; geliştirme sırasında
 * bir sonraki sürümün `-dev` ön sürümüdür. Kural: docs/AJAN_PANELI_PLANI.md › Sürümleme.
 */
export const AJAN_PANELI_SURUMU = '0.1.0-dev';

/**
 * Bu kodun yazıldığı veritabanı şema sürümü: migration sayısıyla aynıdır, her migration
 * `private.set_schema_version(<sıra no>)` ile biter (agent-panel/yapi.test.ts denetler).
 */
export const AJAN_PANELI_SEMA_SURUMU = 1;
