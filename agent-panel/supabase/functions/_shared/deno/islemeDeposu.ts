// Inbox işleyicinin Supabase uygulaması (Edge Function'da, service_role ile). Mantık ../core/inboxIsle.ts içinde.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { EN_COK_DENEME, type IslemeDeposu } from '../core/inboxIsle.ts';

export const supabaseIslemeDeposu = (istemci: SupabaseClient, dosyaOku: IslemeDeposu['dosyaOku']): IslemeDeposu => ({
    dosyaOku,

    async bekleyenler(enCok) {
        const kayitlar = await istemci.from('inbox').select('id, source_id, kind, payload, received_at, attempts')
            .is('processed_at', null).lt('attempts', EN_COK_DENEME).order('id').limit(enCok);
        if (kayitlar.error) throw new Error(`inbox: ${kayitlar.error.message}`);
        if (!kayitlar.data.length) return [];
        const kaynaklar = await istemci.from('sources').select('id, kind, project_id')
            .in('id', [...new Set(kayitlar.data.map(kayit => kayit.source_id))]);
        if (kaynaklar.error) throw new Error(`sources: ${kaynaklar.error.message}`);
        const projeler = await istemci.from('projects').select('id, profile')
            .in('id', [...new Set(kaynaklar.data.map(kaynak => kaynak.project_id))]);
        if (projeler.error) throw new Error(`projects: ${projeler.error.message}`);
        return kayitlar.data.flatMap(({ source_id, ...kayit }) => {
            const kaynak = kaynaklar.data.find(oge => oge.id === source_id);
            const proje = projeler.data.find(oge => oge.id === kaynak?.project_id);
            return kaynak && proje ? [{ ...kayit, kaynak: kaynak.kind, profil: proje.profile }] : [];
        });
    },

    async uygula(id, yazim, kaynakHatasi) {
        const { error } = await istemci.rpc('apply_observations', {
            p_inbox_id: id, p_data: kaynakHatasi === undefined ? yazim : { ...yazim, source_error: kaynakHatasi },
        });
        if (error) throw new Error(`apply_observations: ${error.message}`);
    },

    async basarisiz(kayit, ileti) {
        const { error } = await istemci.from('inbox').update({ attempts: kayit.attempts + 1, error: ileti })
            .eq('id', kayit.id).is('processed_at', null);
        if (error) throw new Error(`inbox: ${error.message}`);
    },
});
