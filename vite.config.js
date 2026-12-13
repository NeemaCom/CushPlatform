import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { injectSeoIntoHtml, STATIC_PRERENDER_ROUTES } from './shared/seo';

function cushSeoPrerenderPlugin() {
  let outDir = 'dist';
  return {
    name: 'cush-seo-prerender',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    closeBundle() {
      const resolvedOutDir = path.resolve(process.cwd(), outDir);
      const baseIndexPath = path.join(resolvedOutDir, 'index.html');
      if (!fs.existsSync(baseIndexPath)) return;

      const baseHtml = fs.readFileSync(baseIndexPath, 'utf-8');
      const verification = {
        google:
          process.env.VITE_GOOGLE_SITE_VERIFICATION ||
          process.env.GOOGLE_SITE_VERIFICATION,
        bing:
          process.env.VITE_BING_SITE_VERIFICATION ||
          process.env.BING_SITE_VERIFICATION,
      };

      for (const entry of STATIC_PRERENDER_ROUTES) {
        const rendered = injectSeoIntoHtml(
          baseHtml,
          entry.route,
          entry.hostname,
          verification,
        );
        const targetPath = path.join(resolvedOutDir, entry.outputFile);
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, rendered, 'utf-8');
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), cushSeoPrerenderPlugin()],
  root: '.',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET || `http://localhost:${process.env.PORT || 5000}`,
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(process.cwd(), './src'),
      '@assets': path.resolve(process.cwd(), './attached_assets'),
      '@shared': path.resolve(process.cwd(), './shared'),
    },
  },
});
