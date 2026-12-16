// Deno giriş noktası; mantık ve testler ../_shared/core içinde (docs/AJAN_PANELI.md › Depo düzeni).
import { saglikIsle } from '../_shared/core/saglik.ts';

Deno.serve(saglikIsle);
