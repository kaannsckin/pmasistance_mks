// Deno giriş noktası; mantık ve testler ../_shared/core/isci.ts içinde (docs/AJAN_PANELI.md › Eşitleme).
// pg_cron çağırır: kimlik doğrulaması X-Worker-Token anahtarıdır (config.toml'da verify_jwt = false).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { githubIstemcisi } from '../_shared/core/githubApi.ts';
import { isciIstegi } from '../_shared/core/isci.ts';
import { supabaseEsitlemeDeposu } from '../_shared/deno/esitlemeDeposu.ts';
import { supabaseIslemeDeposu } from '../_shared/deno/islemeDeposu.ts';

declare const EdgeRuntime: { waitUntil(is: Promise<unknown>): void };

const istemci = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(istek => {
    const api = githubIstemcisi({
        appId: Deno.env.get('GITHUB_APP_ID'), ozelAnahtar: Deno.env.get('GITHUB_APP_PRIVATE_KEY'), getir: fetch,
    });
    return isciIstegi(istek, {
        api,
        esitleme: supabaseEsitlemeDeposu(istemci),
        isleme: supabaseIslemeDeposu(istemci, api.dosyaOku),
        async basla(anahtar) {
            const { data, error } = await istemci.rpc('begin_work', { p_token: anahtar });
            if (error) throw new Error(`begin_work: ${error.message}`);
            return data;
        },
        async bitir() {
            const { error } = await istemci.rpc('end_work');
            if (error) throw new Error(`end_work: ${error.message}`);
        },
        arkaPlanda: is => EdgeRuntime.waitUntil(is),
    });
});
