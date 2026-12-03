import path from 'path';
import { defineConfig } from 'vite';

/**
 * Paylaşılan Wrapped kartı sayfası (wrapped-paylas.html) ayrı derlenir: uygulama paketiyle ortak
 * parça paylaşmaz, bağlantıyı açan kişinin tarayıcısına uygulamanın kodu hiç inmez.
 * `npm run build` uygulamadan sonra bunu da dist/ içine derler.
 */
export default defineConfig({
    build: {
        outDir: 'dist',
        emptyOutDir: false,
        rollupOptions: {
            input: { 'wrapped-paylas': path.resolve(__dirname, 'wrapped-paylas.html') },
            output: { entryFileNames: 'assets/paylas-[hash].js', chunkFileNames: 'assets/paylas-[hash].js', assetFileNames: 'assets/paylas-[hash][extname]' },
        },
    },
});
