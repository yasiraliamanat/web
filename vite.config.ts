import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';

const rootDir = import.meta.dirname || path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  const port = Number(process.env.PORT) || 3000;

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'serve-ads-txt-plain',
        configureServer(server) {
          server.middlewares.use('/ads.txt', (_req, res) => {
            const adsPath = path.resolve(rootDir, 'public/ads.txt');
            const content = fs.existsSync(adsPath)
              ? fs.readFileSync(adsPath, 'utf-8')
              : 'google.com, pub-2859182728126467, DIRECT, f08c47fec0942fa0';
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(content);
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use('/ads.txt', (_req, res) => {
            const adsPath = path.resolve(rootDir, 'dist/ads.txt');
            const content = fs.existsSync(adsPath)
              ? fs.readFileSync(adsPath, 'utf-8')
              : 'google.com, pub-2859182728126467, DIRECT, f08c47fec0942fa0';
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(content);
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port,
      strictPort: true,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      host: '0.0.0.0',
      port,
      strictPort: true,
      allowedHosts: true,
    },
  };
});
