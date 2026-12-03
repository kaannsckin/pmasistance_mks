/**
 * Yerel sürüm (exe) için Wrapped şarkı sesleri: exe'nin yanındaki `planasistan-sesler`
 * klasöründen okunur. Ses dosyaları pakete / depoya konmaz; her kullanıcı kendi dosyasını
 * bu klasöre koyar (ör. `postman.mp3`, `ring.mp3`). Arayüz `/api/local-sounds/<id>` ister.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SOUND_DIR_NAME = 'planasistan-sesler';
export const LOCAL_SOUNDS_PATH = '/api/local-sounds/';

/** Şarkı kimlikleri (utils/wrappedFun.ts `yearSong().id`) ve açıklamaları */
export const SOUND_IDS: [id: string, label: string][] = [
    ['postman', 'Bak Postacı Geliyor (posta işleri)'],
    ['ring', 'Teams Zil Sesi (toplantı / koordinasyon)'],
    ['bug', "Bug'lar Uyumaz (hata ağırlıklı)"],
    ['siren', 'Acil, Çok Acil, En Acil (acil işler)'],
    ['night', "Gece Yarısı Commit'i (gece mesaisi)"],
    ['keyboard', 'Klavye Tıkırtısı (diğerleri)'],
];

const AUDIO_MIME: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', webm: 'audio/webm' };

/** Kimliğe uyan ses dosyası (yalnız bilinen kimlik ve uzantılar; yol dışına çıkılamaz) */
export const findLocalSound = (dir: string, id: string): { file: string; mime: string } | null => {
    if (!SOUND_IDS.some(([k]) => k === id)) return null;
    for (const [ext, mime] of Object.entries(AUDIO_MIME)) {
        const file = join(dir, `${id}.${ext}`);
        if (existsSync(file)) return { file, mime };
    }
    return null;
};

export const SOUND_README = `PlanAsistan Wrapped — şarkı sesleri
=====================================

Bu klasöre koyduğunuz ses dosyaları Wrapped'daki "Yılın şarkısı" slaytında ve
indirilen videoda çalar. Dosyalar yalnız bu bilgisayarda kalır; PlanAsistan
paketine ya da buluta gönderilmez.

Dosya adı şarkının kimliğidir (uzantı: mp3, m4a, ogg, wav):

${SOUND_IDS.map(([id, label]) => `  ${id}.mp3`.padEnd(18) + `→ ${label}`).join('\n')}

En çok 12 saniye çalar. Başlangıç saniyesi uygulamada, şarkı slaytından
değiştirilebilir. Uygulama içinden yüklenen ses bu klasördekinin önüne geçer.
`;

/** İlk açılışta klasör ve açıklama dosyası */
export const prepareSoundDir = (dir: string, mkdir: (d: string) => void): void => {
    try {
        mkdir(dir);
        const readme = join(dir, 'BENIOKU.txt');
        if (!existsSync(readme)) writeFileSync(readme, SOUND_README, 'utf8');
    } catch { /* salt-okunur klasör: sesler üretilen tonla çalar */ }
};

export const readLocalSound = (dir: string, id: string): { body: Buffer; mime: string } | null => {
    const hit = findLocalSound(dir, id);
    if (!hit) return null;
    try { return { body: readFileSync(hit.file), mime: hit.mime }; } catch { return null; }
};
