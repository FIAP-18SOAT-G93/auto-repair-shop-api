import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    fileParallelism: false,
    // Substitui o .env, pois os testes nunca enviam e-mail por um servidor real e
    // as proteções HTTP são conferidas com valores conhecidos.
    env: {
      CORS_ORIGINS: 'https://painel.e2e.test',
      TRUST_PROXY_HOPS: '1',
      LOGIN_RATE_LIMIT: '10',
      SMTP_HOST: 'localhost',
      SMTP_PORT: '1025',
      SMTP_USER: '',
      SMTP_PASSWORD: '',
      MAIL_FROM: 'Oficina <oficina@e2e.test>',
    },
  },
});
