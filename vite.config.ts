import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createAiMiddleware } from './server/ai/nodeAdapter';
import { handleIntegrationRequest, IntegrationRoute } from './server/integrations/handler';
import { handleCloudConfig } from './server/cloud/config';
import { CLOUD_CONFIG_PATH } from './utils/cloudConnection';

/**
 * Yerel geliştirmede /api/ai/* isteklerini AI proxy'sine bağlar. Anahtar
 * .env.local / ortam değişkenlerinden YALNIZCA sunucu tarafında okunur;
 * tarayıcı paketine hiçbir AI değişkeni gömülmez (yayında: api/ai/*).
 */
const aiProxyPlugin = (mode: string): Plugin => {
  // Yönetici panelinden girilen AI ayarları yerelde bu dosyada (şifreli anahtarlarla) tutulur
  const getEnv = () => ({ AI_SETTINGS_FILE: '.planasistan/ai-settings.json', ...loadEnv(mode, '.', ''), ...process.env });
  const middleware = createAiMiddleware(getEnv, { isDev: true });
  const cloud = createAiMiddleware(getEnv, { mountPath: CLOUD_CONFIG_PATH, handler: handleCloudConfig });
  // Kurum entegrasyonları (Jira, Teams, e-posta) — yayında api/integrations/*
  const integrations = createAiMiddleware(getEnv, {
    isDev: true,
    mountPath: '/api/integrations',
    handler: (request, env, opts) => {
      const route = new URL(request.url).pathname.split('/').pop() as IntegrationRoute;
      if (!['health', 'jira-worklogs', 'jira-history', 'jira-issues', 'jira-create', 'jira-sync', 'notify', 'cron-reminder'].includes(route)) return Promise.resolve(new Response('Not found', { status: 404 }));
      return handleIntegrationRequest(request, env, { route, isDev: opts.isDev });
    },
  });
  return {
    name: 'planasistan-ai-proxy',
    configureServer(server) {
      server.middlewares.use('/api/ai', middleware);
      server.middlewares.use('/api/integrations', integrations);
      server.middlewares.use(CLOUD_CONFIG_PATH, cloud);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/ai', middleware);
      server.middlewares.use('/api/integrations', integrations);
      server.middlewares.use(CLOUD_CONFIG_PATH, cloud);
    },
  };
};

export default defineConfig(({ mode }) => {
    return {
      server: {
        port: 3000,
        host: '127.0.0.1',
      },
      plugins: [react(), aiProxyPlugin(mode)],
      // Bilgi Bankası doküman okuyucuları yalnızca gerektiğinde yüklenir; geliştirme
      // sunucusu ilk kullanımda sayfayı yenilemesin diye önceden hazırlanır
      optimizeDeps: { include: ['pdfjs-dist', 'jszip'] },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
