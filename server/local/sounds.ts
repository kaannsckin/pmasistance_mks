/**
 * Yerel sürüm (exe) için Wrapped şarkı sesleri: exe'nin yanındaki `planasistan-sesler`
 * klasöründen okunur. Ses dosyaları pakete / depoya konmaz; her kullanıcı kendi dosyasını
 * bu klasöre koyar (ör. `postman.mp3`, `ring.mp3` ya da yöneticinin kişilere atadığı başka
 * şarkılar). Arayüz `/api/local-sounds/` (liste) ve `/api/local-sounds/<kimlik|dosya adı>` ister.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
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

const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase();
/** Klasördeki dosya adı mı? (yalnız düz ad ve ses uzantısı; alt klasör / yol yok) */
export const isSoundFileName = (name: string): boolean =>
    !!name && name.length <= 160 && !/[\\/:*?"<>|\u0000-\u001f]/.test(name) && !name.startsWith('.') && !!AUDIO_MIME[extOf(name)];

/**
 * İstenen ses: şarkı kimliği (`postman` → postman.mp3 / .m4a …) ya da klasördeki bir dosya adı
 * (`Hande Çalık - Postacı.mp3`, yöneticinin kişiye atadığı şarkılar). Klasör dışına çıkılamaz.
 */
export const findLocalSound = (dir: string, idOrName: string): { file: string; mime: string } | null => {
    if (SOUND_IDS.some(([k]) => k === idOrName)) {
        for (const [ext, mime] of Object.entries(AUDIO_MIME)) {
            const file = join(dir, `${idOrName}.${ext}`);
            if (existsSync(file)) return { file, mime };
        }
        return null;
    }
    if (!isSoundFileName(idOrName)) return null;
    const file = join(dir, idOrName);
    return existsSync(file) ? { file, mime: AUDIO_MIME[extOf(idOrName)] } : null;
};

/** Klasördeki ses dosyaları (yönetici atama ekranı için) */
export const listLocalSounds = (dir: string): { name: string; size: number }[] => {
    try {
        return readdirSync(dir, { withFileTypes: true })
            .filter(d => d.isFile() && isSoundFileName(d.name))
            .map(d => ({ name: d.name, size: statSync(join(dir, d.name)).size }))
            .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    } catch { return []; }
};

export const SOUND_README = `PlanAsistan Wrapped — şarkı sesleri
=====================================

Bu klasöre koyduğunuz ses dosyaları Wrapped'daki "Yılın şarkısı" slaytında ve
indirilen videoda çalar. Dosyalar yalnız bu bilgisayarda kalır; PlanAsistan
paketine ya da buluta gönderilmez.

Klasör boş da kalabilir: yöneticinin buluta yüklediği şarkılar, bulut çalışma
alanına bağlanıp oturum açtığınızda buradan da çalar. Klasördeki dosya,
buluttaki aynı adlı dosyadan önce gelir.

Dosya adı şarkının kimliğidir (uzantı: mp3, m4a, ogg, wav):

${SOUND_IDS.map(([id, label]) => `  ${id}.mp3`.padEnd(18) + `→ ${label}`).join('\n')}

Başka şarkılar da ekleyebilirsiniz (dosya adı serbest, ör. "Postacı.mp3"):
yönetici, Yönetici konsolu › Wrapped ekranında şarkıyı tanımlayıp
kişilere atar. Atama herkese uygulanır; dosya her bilgisayarda bu klasörde
aynı adla bulunmalıdır.

Kaçıncı saniyeden başlayıp kaç saniye (3–60) çalacağını yönetici aynı ekranda
ayarlar; ayarlanmamışsa parçanın başından 25 saniye çalar. Şarkı, şarkı slaytı
açılınca kendiliğinden başlar ve sonraki slaytlarda süresi dolana dek çalar;
sunum videosuna da girer. Paylaşım bağlantısıyla şarkı dosyası paylaşılmaz.
`;

/** İlk açılışta klasör ve açıklama dosyası */
export const prepareSoundDir = (dir: string, mkdir: (d: string) => void): void => {
    try {
        mkdir(dir);
        const readme = join(dir, 'BENIOKU.txt');
        if (!existsSync(readme)) writeFileSync(readme, SOUND_README, 'utf8');
    } catch { /* salt-okunur klasör: sesler üretilen tonla çalar */ }
};

export const readLocalSound = (dir: string, idOrName: string): { body: Buffer; mime: string } | null => {
    const hit = findLocalSound(dir, idOrName);
    if (!hit) return null;
    try { return { body: readFileSync(hit.file), mime: hit.mime }; } catch { return null; }
};
