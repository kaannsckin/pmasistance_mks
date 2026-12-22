/**
 * Depodaki bir dosyayı GitHub Contents API ile okur (pano ve kataloglar). Erişim tokenini ve `fetch`'i çağıran verir;
 * dosya push'taki commit'ten okunur, böylece yeniden işleme aynı içeriği görür.
 */
export type IcerikSonucu =
    | { durum: 'okundu'; metin: string }
    /** Dosya o commit'te yok (silinmiş, taşınmış ya da erişim dışı); işler arşivlenmez, kaynak hatası yazılır. */
    | { durum: 'yok' }
    | { durum: 'hata'; ileti: string };

/** Contents API'nin tek dosya sınırına yakın; daha büyük pano ya da katalog beklenmez. */
export const EN_BUYUK_DOSYA = 1024 * 1024;

export const icerikAdresi = (dosya: { repo: string; path: string; sha: string }): string => {
    const yol = [...dosya.repo.split('/'), 'contents', ...dosya.path.split('/')].map(encodeURIComponent).join('/');
    return `https://api.github.com/repos/${yol}?ref=${encodeURIComponent(dosya.sha)}`;
};

export const githubDosyasiOku = async (
    dosya: { repo: string; path: string; sha: string }, token: string, getir: typeof fetch,
): Promise<IcerikSonucu> => {
    try {
        const yanit = await getir(icerikAdresi(dosya), {
            headers: {
                Accept: 'application/vnd.github.raw+json', Authorization: `Bearer ${token}`,
                'User-Agent': 'ajan-paneli', 'X-GitHub-Api-Version': '2022-11-28',
            },
        });
        if (yanit.status === 404) return { durum: 'yok' };
        if (!yanit.ok) return { durum: 'hata', ileti: `GitHub ${yanit.status} döndü.` };
        const govde = await yanit.arrayBuffer();
        if (govde.byteLength > EN_BUYUK_DOSYA) return { durum: 'hata', ileti: `Dosya ${EN_BUYUK_DOSYA / 1024} KB sınırını aşıyor.` };
        return { durum: 'okundu', metin: new TextDecoder().decode(govde) };
    } catch {
        // Ayrıntı yazılmaz: hata metni adresi (depo adını) taşıyabilir.
        return { durum: 'hata', ileti: 'GitHub\'a ulaşılamadı.' };
    }
};
