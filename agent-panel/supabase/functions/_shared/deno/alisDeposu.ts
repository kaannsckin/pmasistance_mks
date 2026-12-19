// Alış deposunun Supabase uygulaması (Edge Function'da, service_role ile; satır kurallarını aşar).
// Mantık ve testler ../core/githubAlis.ts içinde; burada yalnız sorgular var.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { type AlisDeposu, type GithubKaynagi, type InboxKaydi, profilDepoyuIzliyor } from '../core/githubAlis.ts';

export const supabaseAlisDeposu = (istemci: SupabaseClient): AlisDeposu => ({
    async kaynaklariBul(depo: string): Promise<GithubKaynagi[]> {
        const kaynaklar = await istemci.from('sources').select('id, workspace_id, project_id')
            .eq('kind', 'github').eq('enabled', true);
        if (kaynaklar.error) throw new Error(`sources: ${kaynaklar.error.message}`);
        if (!kaynaklar.data.length) return [];
        const projeler = await istemci.from('projects').select('id, profile')
            .in('id', [...new Set(kaynaklar.data.map(kaynak => kaynak.project_id))]);
        if (projeler.error) throw new Error(`projects: ${projeler.error.message}`);
        const izleyen = new Set(projeler.data.filter(proje => profilDepoyuIzliyor(proje.profile, depo)).map(proje => proje.id));
        return kaynaklar.data.filter(kaynak => izleyen.has(kaynak.project_id))
            .map(kaynak => ({ id: kaynak.id, workspace_id: kaynak.workspace_id }));
    },

    async inboxaYaz(kayitlar: InboxKaydi[]): Promise<number> {
        const yazilan = await istemci.from('inbox')
            .upsert(kayitlar, { onConflict: 'source_id,dedupe_key', ignoreDuplicates: true })
            .select('id');
        if (yazilan.error) throw new Error(`inbox: ${yazilan.error.message}`);
        const kaynaklar = [...new Set(kayitlar.map(kayit => kayit.source_id))];
        const durum = await istemci.from('sources').update({ last_event_at: new Date().toISOString(), last_error: null })
            .in('id', kaynaklar);
        if (durum.error) throw new Error(`sources: ${durum.error.message}`);
        return yazilan.data.length;
    },
});
