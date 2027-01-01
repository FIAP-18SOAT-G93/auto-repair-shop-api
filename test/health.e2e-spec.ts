import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Saúde da API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each(['/health/live', '/health/ready'])(
    '%s responde ok sem token, com o banco no ar',
    async (path) => {
      await request(app.getHttpServer())
        .get(path)
        .expect(200, { status: 'ok' });
    },
  );
});
