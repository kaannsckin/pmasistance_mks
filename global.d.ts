/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** AI proxy farklı bir adresteyse (ör. kurum içi sunucu); varsayılan /api/ai. Gizli DEĞİLDİR. */
  readonly VITE_AI_PROXY_URL?: string;
  /** Halka açık Jira bağlantısı için isteğe bağlı kayıt sayfası kökü. */
  readonly VITE_JIRA_BROWSE_URL?: string;
  /** Kişisel kurulumda herkese açık Wrapped bağlantılarını açar. */
  readonly VITE_ENABLE_PUBLIC_WRAPPED_SHARING?: string;
  /** Wrapped paylaşım sayfasının HTTPS kökü (masaüstünde zorunlu). */
  readonly VITE_SHARE_BASE_URL?: string;
  /** `0`: Ajan Paneli derlemeden çıkarılır (menü girişi, adres girişi ve ekran yok). */
  readonly VITE_AJAN_PANELI?: string;
}
