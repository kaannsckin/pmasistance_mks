/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** AI proxy farklı bir adresteyse (ör. kurum içi sunucu); varsayılan /api/ai. Gizli DEĞİLDİR. */
  readonly VITE_AI_PROXY_URL?: string;
  /** Halka açık Jira bağlantısı için isteğe bağlı kayıt sayfası kökü. */
  readonly VITE_JIRA_BROWSE_URL?: string;
  /** Wrapped paylaşım bağlantılarının kökü (varsayılan: bu site; exe'de yayındaki site) */
  readonly VITE_SHARE_BASE_URL?: string;
}
