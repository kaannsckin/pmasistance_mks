// Eşitlemenin Supabase uygulaması (Edge Function'da, service_role ile). Mantık ../core/esitleme.ts içinde.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { EsitlemeDeposu, EsitlemeKaynagi } from '../core/esitleme.ts';

const denetle = (nerede: string, hata: { message: string } | null): void => {
    if (hata) throw new Error(`${nerede}: ${hata.message}`);
};

export const supabaseEsitlemeDeposu = (istemci: SupabaseClient): EsitlemeDeposu => ({
    async kaynaklar() {
        const { data, error } = await istemci.rpc('due_syncs');
        denetle('due_syncs', error);
        return data as EsitlemeKaynagi[];
    },

    // last_event_at değişmez: o, webhook'un canlı olduğunu gösterir
    async inboxaYaz(kayitlar) {
        const { data, error } = await istemci.from('inbox')
            .upsert(kayitlar, { onConflict: 'source_id,dedupe_key', ignoreDuplicates: true }).select('id');
        denetle('inbox', error);
        return data?.length ?? 0;
    },

    async durumYaz(kaynak, durum) {
        const { data, error } = await istemci.from('sources').update({ sync_state: durum })
            .eq('id', kaynak.id).eq('sync_seq', kaynak.sira).select('id');
        denetle('sources', error);
        return (data?.length ?? 0) > 0;
    },

    async bitir(kaynak, sonEsitleme, sorun) {
        const { error } = await istemci.from('sources').update({
            sync_state: null, sync_finished_at: new Date().toISOString(), sync_error: sorun,
            ...(sonEsitleme ? { last_synced_at: sonEsitleme } : {}),
        }).eq('id', kaynak.id).eq('sync_seq', kaynak.sira);
        denetle('sources', error);
    },

    async dosyalariKapat(projeId, kalanlar) {
        const { error } = await istemci.rpc('retire_files', { p_project: projeId, p_refs: kalanlar });
        denetle('retire_files', error);
    },
});
