import { IconName } from './icons';

/** Yönetici konsolunun bölümleri (kenar çubuğu ve konsol ekranı ortak kullanır) */
export type AdminSection = 'permissions' | 'projects' | 'views' | 'report' | 'health' | 'ai' | 'integrations' | 'forecast' | 'profiles' | 'wrapped' | 'audit' | 'app';

export const ADMIN_SECTIONS: { key: AdminSection; label: string; icon: IconName; description: string }[] = [
    { key: 'permissions', label: 'Yetkiler', icon: 'key', description: 'Rollerin hangi özellikleri kullanacağı' },
    { key: 'projects', label: 'Proje yapılandırması', icon: 'briefcase', description: "Jira'daki gibi: iş akışı ve geçişler, kayıt türleri, zorunlu alanlar ve pano — yapılandırmalar projelere atanır" },
    { key: 'views', label: 'Görünüm ve filtreler', icon: 'eye', description: 'Rol bazında sekmeler, kartlar, kayıt süzgeçleri ve sıralamalar' },
    { key: 'report', label: 'Haftalık rapor akışı', icon: 'report', description: 'Onay adımları ve gönderim kuralları' },
    { key: 'health', label: 'Sağlık puanı', icon: 'gauge', description: 'Girdi ağırlıkları ve bant eşikleri' },
    { key: 'ai', label: 'Yapay zekâ', icon: 'sparkles', description: 'Kurum geneli AI kullanımı, puanlamada halüsinasyon güvenceleri ve kör tahmin' },
    { key: 'integrations', label: 'Entegrasyonlar', icon: 'swap', description: 'Jira, Teams ve e-posta bağlantıları (ayar dosyası yerine panelden)' },
    { key: 'forecast', label: 'Tahmin kalitesi', icon: 'target', description: 'Geriye dönük testler, kalibrasyon, makine öğrenmesi modeli, altın set ve AI kalite kapısı, ince ayar kararı, öneri isabeti' },
    { key: 'profiles', label: 'Profiller', icon: 'users', description: 'Profil değiştirme penceresindeki kişi ↔ rol eşleşmeleri' },
    { key: 'wrapped', label: 'Wrapped', icon: 'gift', description: "Hikâyenin slaytları (gizle, sırala, yeni slayt ekle) ve kişilere atanan şarkılar (ses dosyaları buluta yüklenir; exe'de planasistan-sesler klasöründen de okunur)" },
    { key: 'audit', label: 'Denetim günlüğü', icon: 'history', description: 'Kim, ne zaman, ne yaptı' },
    { key: 'app', label: 'Uygulama', icon: 'database', description: 'Çalışma alanı adı, yedek, veri sağlığı ve bulut eşitleme' },
];
