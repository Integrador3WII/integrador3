import { fileURLToPath } from 'node:url';
import { defineConfig } from 'cypress';
import { createServer } from 'vite';

const host = '127.0.0.1';

async function startPortal(portal, port) {
  const origin = `http://${host}:${port}`;
  const server = await createServer({
    root: fileURLToPath(new URL(`./apps/${portal}/`, import.meta.url)),
    mode: 'cypress',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(origin),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('textilflow-cypress-local-only'),
    },
    server: { host, port, strictPort: true },
    plugins: [{
      name: 'reject-unmocked-portal-api',
      configureServer(vite) {
        vite.middlewares.use((req, res, next) => {
          if (!/^\/(auth|rest|storage|functions)\/v1(?:\/|$)/.test(req.url || '')) return next();
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: `Unmocked fixture request: ${req.method} ${req.url}` }));
        });
      },
    }],
  });
  try {
    await server.listen();
    return { origin, close: () => server.close() };
  } catch (error) {
    await server.close();
    throw error;
  }
}

export default defineConfig({
  viewportWidth: 1280,
  viewportHeight: 900,
  allowCypressEnv: false,
  video: false,
  screenshotsFolder: 'cypress/results/portals/screenshots',
  downloadsFolder: 'cypress/results/portals/downloads',
  e2e: {
    specPattern: 'cypress/e2e/portals/**/*.cy.js',
    supportFile: false,
    testIsolation: true,
    async setupNodeEvents(on, config) {
      const client = await startPortal('client-web', Number(process.env.CLIENT_CYPRESS_PORT || 4318));
      try {
        const workshop = await startPortal('mobile', Number(process.env.WORKSHOP_CYPRESS_PORT || 4319));
        on('after:run', () => Promise.all([client.close(), workshop.close()]));
        return {
          ...config,
          baseUrl: client.origin,
          expose: { ...config.expose, workshopUrl: workshop.origin },
        };
      } catch (error) {
        await client.close();
        throw error;
      }
    },
  },
});
