import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: process.env.CYPRESS_BASE_URL || 'http://127.0.0.1:5174',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: false,
    screenshotOnRunFailure: true,
    video: true,

    setupNodeEvents(on, config) {
      return config;
    },
  },

  expose: {
    clientBaseUrl:
      process.env.CYPRESS_CLIENT_BASE_URL || 'http://127.0.0.1:5175',
  },
});
