// Deno giriş noktası; mantık ve testler ../_shared/core/githubAlis.ts içinde (docs/AJAN_PANELI.md › Depo düzeni).
// GitHub isteği JWT taşımaz: kimlik doğrulaması webhook imzasıdır (config.toml'da verify_jwt = false).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { githubAlisIsle } from '../_shared/core/githubAlis.ts';
import { supabaseAlisDeposu } from '../_shared/deno/alisDeposu.ts';

const istemci = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
});
const depo = supabaseAlisDeposu(istemci);

Deno.serve(istek => githubAlisIsle(istek, { gizli: Deno.env.get('GITHUB_WEBHOOK_SECRET'), depo }));
