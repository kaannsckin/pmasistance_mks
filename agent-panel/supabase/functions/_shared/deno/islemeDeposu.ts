// Inbox işleyicinin Supabase uygulaması (Edge Function'da, service_role ile). Mantık ../core/inboxIsle.ts içinde.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { denemeArasi, EN_COK_DENEME, type IslemeDeposu } from '../core/inboxIsle.ts';

export const supabaseIslemeDeposu = (istemci: SupabaseClient, dosyaOku: IslemeDeposu['dosyaOku']): IslemeDeposu => ({
    dosyaOku,

    async bekleyenler(enCok) {
        const kayitlar = await istemci.from('inbox').select('id, source_id, kind, payload, received_at, attempts')
            .is('processed_at', null).lt('attempts', EN_COK_DENEME)
            .or(`next_attempt_at.is.null,next_attempt_at.lte.${new Date().toISOString()}`).order('id').limit(enCok);
        if (kayitlar.error) throw new Error(`inbox: ${kayitlar.error.message}`);
        if (!kayitlar.data.length) return [];
        const kaynaklar = await istemci.from('sources').select('id, kind, project_id')
            .in('id', [...new Set(kayitlar.data.map(kayit => kayit.source_id))]);
        if (kaynaklar.error) throw new Error(`sources: ${kaynaklar.error.message}`);
        const projeler = await istemci.from('projects').select('id, profile, profile_version')
            .in('id', [...new Set(kaynaklar.data.map(kaynak => kaynak.project_id))]);
        if (projeler.error) throw new Error(`projects: ${projeler.error.message}`);
        return kayitlar.data.flatMap(({ source_id, ...kayit }) => {
            const kaynak = kaynaklar.data.find(oge => oge.id === source_id);
            const proje = projeler.data.find(oge => oge.id === kaynak?.project_id);
            return kaynak && proje ? [{ ...kayit, kaynak: kaynak.kind, profil: proje.profile, profil_surumu: proje.profile_version }] : [];
        });
    },

    async uygula(kayit, yazim, kaynakHatasi) {
        const { error } = await istemci.rpc('apply_observations', {
            p_inbox_id: kayit.id,
            p_data: { ...yazim, profile_version: kayit.profil_surumu, ...(kaynakHatasi === undefined ? {} : { source_error: kaynakHatasi }) },
        });
        if (error) throw new Error(`apply_observations: ${error.message}`);
    },

    async basarisiz(kayit, ileti) {
        const { error } = await istemci.from('inbox').update({
            attempts: kayit.attempts + 1, error: ileti, next_attempt_at: new Date(Date.now() + denemeArasi(kayit.attempts)).toISOString(),
        })
            // Bu arada profil değiştiyse deneme sayacı sıfırlanmıştır; üzerine yazılmaz
            .eq('id', kayit.id).eq('attempts', kayit.attempts).is('processed_at', null);
        if (error) throw new Error(`inbox: ${error.message}`);
    },
});
