import { fileURLToPath } from 'node:url';
import { defineConfig } from 'cypress';
import { createServer } from 'vite';

const adminRoot = fileURLToPath(new URL('./apps/admin-web/', import.meta.url));

export default defineConfig({
  viewportWidth: 1440,
  viewportHeight: 900,
  allowCypressEnv: false,
  video: false,
  screenshotsFolder: 'cypress/results/admin/screenshots',
  e2e: {
    specPattern: 'cypress/e2e/admin/**/*.cy.js',
    supportFile: false,
    testIsolation: true,
    async setupNodeEvents(on, config) {
      // Use a loopback URL and a test key even when real credentials exist in .env.
      const host = '127.0.0.1';
      const port = Number(process.env.ADMIN_CYPRESS_PORT || 4317);
      const origin = `http://${host}:${port}`;
      process.env.VITE_SUPABASE_URL = origin;
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'textilflow-cypress-local-only';

      const server = await createServer({
        root: adminRoot,
        mode: 'cypress',
        server: { host, port, strictPort: true },
        plugins: [{
          name: 'reject-unmocked-admin-api',
          configureServer(vite) {
            vite.middlewares.use((req, res, next) => {
              if (!/^\/(auth|rest|storage|functions)\/v1(?:\/|$)/.test(req.url || '')) return next();
              res.writeHead(500, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ message: `Unmocked test request: ${req.method} ${req.url}` }));
            });
          },
        }],
      });

      try {
        await server.listen();
      } catch (error) {
        await server.close();
        throw error;
      }
      on('after:run', () => server.close());
      return { ...config, baseUrl: origin };
    },
  },
});
