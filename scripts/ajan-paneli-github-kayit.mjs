// Ajan Paneli'nin GitHub uygulaması için hazır doldurulmuş kayıt bağlantısını yazar (docs/AJAN_PANELI_KURULUM.md › GitHub uygulaması).
// Kullanım: node scripts/ajan-paneli-github-kayit.mjs <uygulama adı> <proje adresi> <panel adresi> [kuruluş]
// Adresler yalnız ekrana yazılır; depoya ya da bir dosyaya yazılmaz.
import { githubKayitAdresi } from '../agent-panel/supabase/functions/_shared/core/githubUygulamasi.ts';

const [ad, projeAdresi, anaSayfa, kurulus] = process.argv.slice(2);
if (!ad || !projeAdresi || !anaSayfa) {
    console.error('Kullanım: node scripts/ajan-paneli-github-kayit.mjs <uygulama adı> <proje adresi> <panel adresi> [kuruluş]');
    process.exit(2);
}
try {
    console.log(githubKayitAdresi({ ad, projeAdresi, anaSayfa, kurulus }));
} catch (hata) {
    console.error(hata instanceof Error ? hata.message : String(hata));
    process.exit(1);
}
