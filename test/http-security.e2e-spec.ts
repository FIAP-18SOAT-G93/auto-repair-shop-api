import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureHttpSecurity } from '../src/shared/infrastructure/http/configure-http-security.js';

const ALLOWED_ORIGIN = 'https://painel.e2e.test';

describe('Proteções HTTP (e2e)', () => {
  let app: NestExpressApplication;

  const api = () => request(app.getHttpServer());

  /** Envia um corpo vazio, como se viesse do IP informado pelo proxy. */
  const postFrom = (forwardedFor: string, path: string) =>
    api().post(path).set('X-Forwarded-For', forwardedFor).send({});

  async function exhaust(ip: string, path: string, limit: number) {
    const statuses = new Set<number>();
    for (let sent = 0; sent < limit; sent++) {
      statuses.add((await postFrom(ip, path)).status);
    }
    return [...statuses];
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      rawBody: true,
    });
    configureHttpSecurity(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('cabeçalhos', () => {
    it('envia os cabeçalhos de segurança e não revela o Express', async () => {
      const { headers } = await api().get('/health/live').expect(200);

      expect(headers).toMatchObject({
        'x-content-type-options': 'nosniff',
        'cross-origin-resource-policy': 'same-origin',
      });
      expect(headers).not.toHaveProperty('x-powered-by');
    });

    it('só aceita scripts da própria API, sem forçar HTTPS', async () => {
      const { headers } = await api().get('/health/live').expect(200);
      const policy = headers['content-security-policy'];

      expect(policy).toContain("script-src 'self'");
      expect(policy).not.toContain('upgrade-insecure-requests');
    });
  });

  describe('CORS', () => {
    it('libera a origem configurada', async () => {
      const { headers } = await api()
        .get('/health/live')
        .set('Origin', ALLOWED_ORIGIN);

      expect(headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    });

    it('não libera outra origem', async () => {
      const { headers } = await api()
        .get('/health/live')
        .set('Origin', 'https://outro-site.test');

      expect(headers).not.toHaveProperty('access-control-allow-origin');
    });
  });

  describe('limite de requisições', () => {
    it.each([
      ['/auth/login', 10, 400, '203.0.113.1'],
      ['/auth/customer', 10, 400, '203.0.113.2'],
      ['/webhooks/quote-decisions', 60, 401, '203.0.113.3'],
    ])(
      '%s aceita %i requisições por minuto e depois responde 429',
      async (path, limit, statusBefore, ip) => {
        expect(await exhaust(ip, path, limit)).toEqual([statusBefore]);

        const blocked = await postFrom(ip, path).expect(429);

        expect(blocked.body.message).toBe(
          'Muitas requisições. Aguarde um minuto e tente de novo',
        );
        expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
      },
    );

    it('conta cada IP e cada rota em separado', async () => {
      await exhaust('203.0.113.10', '/auth/login', 10);
      await postFrom('203.0.113.10', '/auth/login').expect(429);

      await postFrom('203.0.113.11', '/auth/login').expect(400);
      await postFrom('203.0.113.10', '/auth/customer').expect(400);
    });

    it('não é burlado por um X-Forwarded-For inventado pelo cliente', async () => {
      const throughProxy = (invented: string) => `${invented}, 203.0.113.20`;
      for (let sent = 0; sent < 10; sent++) {
        await postFrom(throughProxy(`198.51.100.${sent}`), '/auth/login');
      }

      await postFrom(throughProxy('198.51.100.99'), '/auth/login').expect(429);
    });

    it('não limita as outras rotas', async () => {
      expect(await exhaust('203.0.113.30', '/customers', 15)).toEqual([401]);
    });
  });
});
