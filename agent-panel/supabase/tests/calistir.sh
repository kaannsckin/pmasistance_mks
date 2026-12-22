#!/usr/bin/env bash
# Ajan Paneli veritabanı testleri: bütün migration'lar iki kez uygulanır (yeniden çalıştırılabilirlik),
# ardından satır kuralı ve yetki testleri çalışır.
#
# Kullanım: agent-panel/supabase/tests/calistir.sh <veritabanı adresi> [--taklit]
#   CI:      supabase --workdir agent-panel db start ile açılan gerçek Supabase veritabanı
#   --taklit: Docker'sız yerel çalışma; boş bir PostgreSQL'e önce tests/supabase_stub.sql kurulur
set -euo pipefail

db="${1:?veritabanı adresi gerekli}"
kok="$(cd "$(dirname "$0")/.." && pwd)"
export PGOPTIONS='-c client_min_messages=warning'

if [[ "${2:-}" == "--taklit" ]]; then
    psql "$db" -v ON_ERROR_STOP=1 -q -f "$kok/tests/supabase_stub.sql"
fi
for tur in 1 2; do
    for dosya in "$kok"/migrations/*.sql; do
        psql "$db" -v ON_ERROR_STOP=1 -q -o /dev/null -f "$dosya"
    done
done
# Beklenen şema sürümü migration sayısıdır (agent-panel/yapi.test.ts aynı kuralı kaynakta denetler)
sema="$(ls "$kok"/migrations/*.sql | wc -l | tr -d ' ')"
psql "$db" -v ON_ERROR_STOP=1 -v sema="$sema" -f "$kok/tests/rls_test.sql"
psql "$db" -v ON_ERROR_STOP=1 -f "$kok/tests/baglama_test.sql"
psql "$db" -v ON_ERROR_STOP=1 -f "$kok/tests/esitleme_test.sql"
echo "Ajan Paneli veritabanı testleri geçti."
