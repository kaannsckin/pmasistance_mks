/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** AI proxy farklı bir adresteyse (ör. kurum içi sunucu); varsayılan /api/ai. Gizli DEĞİLDİR. */
  readonly VITE_AI_PROXY_URL?: string;
  /** Jira kayıt sayfası kökü (varsayılan https://jira.bilgem.tubitak.gov.tr/browse) */
  readonly VITE_JIRA_BROWSE_URL?: string;
  /** Wrapped paylaşım bağlantılarının kökü (varsayılan: bu site; exe'de yayındaki site) */
  readonly VITE_SHARE_BASE_URL?: string;
}
