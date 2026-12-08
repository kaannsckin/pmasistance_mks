import { rootCertificates } from 'node:tls';
import { describe, expect, it } from 'vitest';
import { BROWSER_KEY_HEADER, BROWSER_PROVIDER_HEADER } from '../../utils/ai/protocol';
import { readBrowserKey } from './browserKey';
import { readAiConfig } from './config';
import { corporateCaFor, parseCorporatePreset } from './corporatePreset';
import { extraCaFor } from './tls';
import { aiUpstreamAllowed } from './upstreamPolicy';

const ca = rootCertificates[0];
const other = rootCertificates[1];
const KEY = 'ornek-anahtar-0123456789abcdef';
const PRESET = {
    aiBaseUrl: 'https://ai.example.org/v1/',
    caCerts: ca.replace(/\n/g, '\\n'),
    caHosts: ['example.org'],
    legacyProviders: ['eski-ad'],
};
const KURUM = JSON.stringify(PRESET);

describe('kurum ön ayarı (PLANASISTAN_KURUM)', () => {
    it('JSON ya da base64 kodlu JSON okunur; geçersiz alanlar atılır', () => {
        const parsed = parseCorporatePreset(KURUM);
        expect(parsed).toEqual({ aiBaseUrl: 'https://ai.example.org/v1', caCerts: [ca], caHosts: ['example.org'], legacyProviders: ['eski-ad'] });
        expect(parseCorporatePreset(Buffer.from(KURUM).toString('base64'))).toEqual(parsed);
        expect(parseCorporatePreset(JSON.stringify({ aiBaseUrl: 'http://ai.example.org/v1', caHosts: 'example.org, *.ornek.example, kötü host' })))
            .toEqual({ aiBaseUrl: undefined, caCerts: [], caHosts: ['example.org', 'ornek.example'], legacyProviders: [] });
        expect(parseCorporatePreset('{bozuk')).toBeUndefined();
        expect(parseCorporatePreset('')).toBeUndefined();
    });

    it('eski sağlayıcı adı kurumsal ağ geçidi olur, adres ön ayardan gelir', () => {
        const env = { PLANASISTAN_KURUM: KURUM, AI_PROVIDER: 'Eski-Ad', AI_API_KEY: KEY, AI_AUTH_MODE: 'none' };
        expect(readAiConfig(env).config).toMatchObject({ provider: 'kurum', baseUrl: 'https://ai.example.org/v1', model: 'general' });
        expect(readAiConfig({ ...env, AI_PROVIDER: 'kurum' }).config).toMatchObject({ provider: 'kurum', baseUrl: 'https://ai.example.org/v1' });
        // Açık adres ön ayarın önüne geçer
        expect(readAiConfig({ ...env, AI_BASE_URL: 'https://baska.example/v1' }).config?.baseUrl).toBe('https://baska.example/v1');
        // Ön ayar yoksa eski ad tanınmaz, kurumsal sağlayıcı adres ister
        expect(readAiConfig({ ...env, PLANASISTAN_KURUM: '' }).problem).toMatch(/Geçersiz AI_PROVIDER/);
        expect(readAiConfig({ ...env, PLANASISTAN_KURUM: '', AI_PROVIDER: 'kurum' }).problem).toMatch(/AI_BASE_URL tanımlanmalı/);
    });

    it('ağ geçidinin kökeni onaylı AI kökenlerine eklenir', () => {
        const env = { PLANASISTAN_KURUM: KURUM, PLANASISTAN_INTEGRATION_WORKSPACE_ID: '00000000-0000-0000-0000-000000000001' };
        expect(aiUpstreamAllowed(env, 'https://ai.example.org/v1/chat/completions')).toBe(true);
        expect(aiUpstreamAllowed(env, 'https://api.openai.com/v1/chat/completions')).toBe(false);
        expect(aiUpstreamAllowed({ ...env, PLANASISTAN_KURUM: '' }, 'https://ai.example.org/v1/chat/completions')).toBe(false);
    });

    it('kurum zinciri yalnız ön ayarın alan adlarına giden HTTPS isteklerinde eklenir', () => {
        const env = { PLANASISTAN_KURUM: KURUM };
        expect(corporateCaFor('https://ai.example.org/v1', env)).toEqual([ca]);
        expect(corporateCaFor('https://jira.example.org/rest/api/2/search', env)).toEqual([ca]);
        expect(corporateCaFor('https://example.org.saldirgan.example/', env)).toEqual([]);
        expect(corporateCaFor('http://ai.example.org/v1', env)).toEqual([]);
        expect(corporateCaFor('https://api.openai.com/v1', env)).toEqual([]);
        // Kendi AI_CA_CERTS ayarıyla birlikte, tekrar etmeden
        expect(extraCaFor('https://ai.example.org/v1', { ...env, AI_CA_CERTS: other + '\n' + ca })).toEqual([other, ca]);
        expect(extraCaFor('https://api.openai.com/v1', { ...env, AI_CA_CERTS: other, AI_CA_HOSTS: 'example.org' })).toEqual([]);
        // Alan adı listesi yoksa zincir hiçbir yere uygulanmaz
        expect(corporateCaFor('https://ai.example.org/v1', { PLANASISTAN_KURUM: JSON.stringify({ ...PRESET, caHosts: [] }) })).toEqual([]);
    });

    it('tarayıcıda eski adla saklanan kurumsal bağlantı ön ayarın adresine gider', () => {
        const request = new Request('http://x/api/ai/chat', { headers: { [BROWSER_KEY_HEADER]: KEY, [BROWSER_PROVIDER_HEADER]: 'eski-ad' } });
        expect(readBrowserKey(request, { PLANASISTAN_KURUM: KURUM }).conn).toEqual({ provider: 'kurum', key: KEY, model: undefined, baseUrl: 'https://ai.example.org/v1' });
        expect(readBrowserKey(request, {}).problem).toMatch(/sağlayıcı tanınmadı/);
    });
});
