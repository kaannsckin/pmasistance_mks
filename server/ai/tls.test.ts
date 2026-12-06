import { rootCertificates } from 'node:tls';
import { describe, expect, it } from 'vitest';
import { describeNetworkError, extraCaFor, networkErrorCode, proxySettings, upstreamFetch } from './tls';

const GATEWAY = 'https://ai.example.org/v1/chat/completions';
const ca = rootCertificates[0];

describe('extraCaFor', () => {
    it('ek CA yalnız yapılandırılmış HTTPS alanında kullanılır', () => {
        const env = { AI_CA_CERTS: ca, AI_CA_HOSTS: 'example.org' };
        expect(extraCaFor(GATEWAY, env)).toEqual([ca]);
        expect(extraCaFor('https://api.openai.com/v1/chat', env)).toEqual([]);
        expect(extraCaFor('https://example.org.other.example/v1', env)).toEqual([]);
        expect(extraCaFor('http://ai.example.org/v1', env)).toEqual([]);
    });

    it('kaçışlı PEM ve yinelenen sertifikaları destekler', () => {
        const escaped = ca.replace(/\n/g, '\\n');
        expect(extraCaFor(GATEWAY, { AI_CA_CERTS: escaped + '\n' + ca })).toEqual([ca]);
    });
});

describe('upstreamFetch', () => {
    it('ek CA ajanını tekrar kullanır', () => {
        expect(upstreamFetch(GATEWAY, {})).toBe(fetch);
        const env = { AI_CA_CERTS: ca };
        const first = upstreamFetch(GATEWAY, env);
        expect(first).not.toBe(fetch);
        expect(upstreamFetch('https://ai.example.org/v1/embeddings', env)).toBe(first);
    });
});

describe('ağ hatası açıklaması', () => {
    const fail = (cause: unknown) => new TypeError('fetch failed', { cause });

    it('kodu iç içe nedenlerden ve AggregateError içinden çıkarır', () => {
        expect(networkErrorCode(fail(Object.assign(new Error('x'), { code: 'ENOTFOUND' })))).toBe('ENOTFOUND');
        const agg = new AggregateError([Object.assign(new Error('y'), { code: 'ECONNREFUSED' })]);
        expect(networkErrorCode(fail(agg))).toBe('ECONNREFUSED');
        expect(networkErrorCode(new TypeError('fetch failed'))).toBeUndefined();
    });

    it('sertifika, DNS ve bağlantı hatalarını ayırt eder', () => {
        expect(describeNetworkError(fail({ code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }))).toMatch(/sertifika.*AI_CA_CERTS/);
        expect(describeNetworkError(fail({ code: 'ENOTFOUND' }))).toMatch(/alan adı çözümlenemedi/);
        expect(describeNetworkError(fail({ code: 'UND_ERR_CONNECT_TIMEOUT' }))).toMatch(/bağlantı kurulamadı/);
        expect(describeNetworkError(new TypeError('fetch failed'))).toMatch(/AI_BASE_URL/);
    });
});

describe('vekil sunucu', () => {
    it('HTTPS_PROXY / HTTP_PROXY ve NO_PROXY yalnız verilen ortamdan okunur', () => {
        expect(proxySettings({})).toBeNull();
        expect(proxySettings({ HTTPS_PROXY: '  ' })).toBeNull();
        expect(proxySettings({ https_proxy: 'http://vekil:8080', NO_PROXY: '.kurum.gov.tr' }))
            .toEqual({ httpsProxy: 'http://vekil:8080', httpProxy: '', noProxy: '.kurum.gov.tr' });
    });

    it('vekil tanımlıysa global fetch yerine vekilli fetch döner ve önbelleğe alınır', () => {
        const env = { HTTPS_PROXY: 'http://vekil.kurum:8080' };
        const a = upstreamFetch('https://prod.logic.azure.com/x', env);
        expect(a).not.toBe(fetch);
        expect(upstreamFetch('https://hooks.slack.com/y', env)).toBe(a);
        // Ek sertifikayla birlikte ayrı bir fetch
        expect(upstreamFetch(GATEWAY, { ...env, AI_CA_CERTS: ca })).not.toBe(a);
    });

    it('hata açıklaması denetlenecek ayarı ve vekil ipucunu söyler; zaman aşımını ayırır', () => {
        const fail = (cause: unknown) => new TypeError('fetch failed', { cause });
        expect(describeNetworkError(fail({ code: 'ENOTFOUND' }), 'TEAMS_WEBHOOK_URL')).toMatch(/TEAMS_WEBHOOK_URL.*HTTPS_PROXY/);
        expect(describeNetworkError(fail({ code: 'ECONNREFUSED' }), 'TEAMS_WEBHOOK_URL')).toMatch(/bağlantı kurulamadı.*HTTPS_PROXY/);
        expect(describeNetworkError(new TypeError('fetch failed'), 'TEAMS_WEBHOOK_URL')).toMatch(/TEAMS_WEBHOOK_URL/);
        expect(describeNetworkError(new DOMException('x', 'TimeoutError'), 'TEAMS_WEBHOOK_URL')).toMatch(/zamanında yanıt vermedi/);
    });
});
