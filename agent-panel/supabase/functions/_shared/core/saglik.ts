import { AJAN_PANELI_SURUMU } from './surum.ts';

/** `health` fonksiyonunun yanıtı: yayındaki sunucu kodunun hangi modül sürümünden olduğunu söyler. */
export interface SaglikYaniti {
    durum: 'ok';
    modul: 'ajan-paneli';
    surum: string;
}

// Tarayıcıdaki panel sürüm uyumunu denetlerken çağırır; supabase-js istemci başlıklarını da gönderir.
const CORS: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};

const json = (govde: unknown, status: number, ek: Record<string, string> = {}): Response =>
    new Response(JSON.stringify(govde), {
        status,
        headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...ek },
    });

export const saglikYaniti = (): SaglikYaniti => ({ durum: 'ok', modul: 'ajan-paneli', surum: AJAN_PANELI_SURUMU });

export const saglikIsle = (istek: Request): Response => {
    if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (istek.method !== 'GET') return json({ hata: 'Yalnız GET desteklenir.' }, 405, { Allow: 'GET, OPTIONS' });
    return json(saglikYaniti(), 200);
};
