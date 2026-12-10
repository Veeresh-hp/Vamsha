import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

function embeddedVamshaApiPlugin(): Plugin {
  return {
    name: 'vamsha-embedded-api',
    async configureServer(server) {
      process.env.VAMSHA_EMBEDDED = 'true';
      let expressApp = (await server.ssrLoadModule('/server/index.ts')).createApp({ serveStatic: false });

      server.watcher.on('change', async (file) => {
        if (file.includes(`${path.sep}server${path.sep}`) || file.includes(`${path.sep}shared${path.sep}`)) {
          const mod = await server.ssrLoadModule('/server/index.ts');
          expressApp = mod.createApp({ serveStatic: false });
        }
      });

      server.middlewares.use((req, res, next) => {
        if (req.url && (req.url.startsWith('/api') || req.url.startsWith('/uploads'))) {
          return expressApp(req, res, next);
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), embeddedVamshaApiPlugin()],
  css: {
    postcss: {
      plugins: [],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'shared'),
    },
  },
  server: {
    port: 5173,
  },
});
