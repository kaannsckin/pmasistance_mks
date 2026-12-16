import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    GITHUB_IZINLERI, GITHUB_OLAY_IZNI, GITHUB_OLAYLARI, githubKayitAdresi, githubWebhookAdresi,
} from './githubUygulamasi.ts';

const SECENEK = { ad: 'ajan-paneli-ornek', projeAdresi: 'https://ornekpanel.supabase.co', anaSayfa: 'https://ornek.example.org' };

describe('GitHub uygulaması tanımı', () => {
    it('bütün izinler salt okunur', () => {
        expect(Object.values(GITHUB_IZINLERI).every(duzey => duzey === 'read')).toBe(true);
    });

    it('her olayın gerektirdiği izin listede, her izin bir olayda ya da temel izin', () => {
        for (const izin of Object.values(GITHUB_OLAY_IZNI)) expect(Object.keys(GITHUB_IZINLERI)).toContain(izin);
        // statuses: commit durumları eşitlemede API'den okunur; metadata her uygulamada zorunludur
        const kullanilan = new Set<string>([...Object.values(GITHUB_OLAY_IZNI), 'statuses', 'metadata']);
        expect(Object.keys(GITHUB_IZINLERI).filter(izin => !kullanilan.has(izin))).toEqual([]);
    });

    it('kurulum belgesindeki izin ve olay listeleri tanımla aynı', () => {
        const belge = readFileSync(new URL('../../../../../docs/AJAN_PANELI_KURULUM.md', import.meta.url), 'utf8');
        const liste = (baslik: string): string[] => {
            const m = belge.match(new RegExp(`\\*\\*${baslik}:\\*\\* yalnız şunlar[^:]*:([^.]*)\\.`));
            expect(m, `${baslik} listesi`).not.toBeNull();
            return m![1].split(',').map(oge => oge.trim().toLowerCase().replace(/\s+/g, '_')).sort();
        };
        expect(liste('Repository permissions')).toEqual(
            Object.keys(GITHUB_IZINLERI).map(izin => (izin === 'statuses' ? 'commit_statuses' : izin)).sort());
        expect(liste('Subscribe to events')).toEqual([...GITHUB_OLAYLARI].sort());
    });
});

describe('githubKayitAdresi', () => {
    it('kişisel hesapta yeni uygulama sayfasını izinler, olaylar ve webhook ile doldurur', () => {
        const adres = new URL(githubKayitAdresi(SECENEK));
        expect(adres.origin + adres.pathname).toBe('https://github.com/settings/apps/new');
        const p = adres.searchParams;
        expect(p.get('name')).toBe('ajan-paneli-ornek');
        expect(p.get('url')).toBe('https://ornek.example.org/');
        expect(p.get('public')).toBe('false');
        expect(p.get('webhook_active')).toBe('true');
        expect(p.get('webhook_url')).toBe('https://ornekpanel.supabase.co/functions/v1/ingest-github');
        expect(p.getAll('events[]')).toEqual(GITHUB_OLAYLARI);
        for (const [izin, duzey] of Object.entries(GITHUB_IZINLERI)) expect(p.get(izin)).toBe(duzey);
        expect(p.has('webhook_secret')).toBe(false); // gizli değer bağlantıya girmez
        expect([...p.values()]).not.toContain('write');
    });

    it('kuruluşa kayıt', () => {
        expect(new URL(githubKayitAdresi({ ...SECENEK, kurulus: 'ornek-kurum' })).pathname)
            .toBe('/organizations/ornek-kurum/settings/apps/new');
    });

    it('webhook adresi yalnız projenin kökünü kullanır', () => {
        expect(githubWebhookAdresi('https://ornekpanel.supabase.co/rest/v1/?x=1')).toBe('https://ornekpanel.supabase.co/functions/v1/ingest-github');
    });

    it('geçersiz girdi Türkçe hata verir', () => {
        expect(() => githubKayitAdresi({ ...SECENEK, ad: ' ' })).toThrow('Uygulama adı 1–34 karakter olmalı.');
        expect(() => githubKayitAdresi({ ...SECENEK, ad: 'a'.repeat(35) })).toThrow('Uygulama adı');
        expect(() => githubKayitAdresi({ ...SECENEK, projeAdresi: 'http://ornekpanel.supabase.co' })).toThrow('Proje adresi https ile başlamalı.');
        expect(() => githubKayitAdresi({ ...SECENEK, anaSayfa: 'ornek' })).toThrow('Ana sayfa geçerli bir adres değil.');
        expect(() => githubKayitAdresi({ ...SECENEK, kurulus: 'ornek kurum' })).toThrow('Kuruluş adı');
    });
});
