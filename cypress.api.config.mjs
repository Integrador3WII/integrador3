import { defineConfig } from 'cypress';
import { startContractServer } from './qa/api/fixture.mjs';

export default defineConfig({
  allowCypressEnv: false,
  video: false,
  screenshotsFolder: 'cypress/results/api/screenshots',
  e2e: {
    specPattern: 'cypress/e2e/api/**/*.cy.js',
    supportFile: false,
    async setupNodeEvents(on, config) {
      const server = await startContractServer();
      on('task', { resetApiFixture: server.reset });
      on('after:run', () => server.close());
      return { ...config, expose: { ...config.expose, contractOrigin: server.origin } };
    },
  },
});
