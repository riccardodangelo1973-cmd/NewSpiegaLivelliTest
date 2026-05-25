import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'api-explain-dev-server',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url === '/api/explain' || req.url?.startsWith('/api/explain?')) {
              try {
                let body = {};
                if (req.method === 'POST') {
                  body = await new Promise((resolve, reject) => {
                    let chunkStr = '';
                    req.on('data', chunk => { chunkStr += chunk; });
                    req.on('end', () => {
                      try { resolve(JSON.parse(chunkStr)); } catch (e) { resolve({}); }
                    });
                    req.on('error', reject);
                  });
                }

                // Load and execute typescript handler
                const { default: handler } = await server.ssrLoadModule('./api/explain.ts');
                
                const customReq = Object.assign(req, { body });
                const customRes = Object.assign(res, {
                  status(code: number) {
                    res.statusCode = code;
                    return this;
                  },
                  json(data: any) {
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify(data));
                    return this;
                  },
                  setHeader(name: string, value: string) {
                    res.setHeader(name, value);
                    return this;
                  }
                });

                await handler(customReq, customRes);
              } catch (err: any) {
                console.error("Vite API Dev Server Error:", err);
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: err.message || 'Developer Server API Error' }));
              }
            } else {
              next();
            }
          });
        }
      }
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
