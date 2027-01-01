import type { Server } from 'node:http';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { Public } from '../src/modules/auth/presentation/decorators.js';
import { UnitOfWork } from '../src/shared/application/unit-of-work.js';
import { PrismaTransactionHost } from '../src/shared/infrastructure/database/prisma-transaction-host.js';
import { PrismaModule } from '../src/shared/infrastructure/database/prisma.module.js';

function createSignal() {
  let emit!: () => void;
  const received = new Promise<void>((resolve) => {
    emit = resolve;
  });
  return { emit, received };
}

const started = createSignal();
const canFinish = createSignal();

@Public()
@Controller('slow-transaction')
class SlowTransactionController {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly host: PrismaTransactionHost,
  ) {}

  @Get()
  run(): Promise<unknown> {
    return this.unitOfWork.run(async () => {
      started.emit();
      await canFinish.received;
      return this.host.client.$queryRaw`SELECT 1 AS result`;
    });
  }
}

describe('Desligamento gracioso (e2e)', () => {
  let app: INestApplication<Server>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, PrismaModule],
      controllers: [SlowTransactionController],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
  });

  it('termina a requisição em andamento antes de fechar o banco', async () => {
    const server = app.getHttpServer();
    const pending = request(server)
      .get('/slow-transaction')
      .then((response) => response);
    await started.received;

    const closing = app.close();
    await vi.waitUntil(() => !server.listening);
    canFinish.emit();

    const response = await pending;
    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ result: 1 }]);
    await closing;
  });
});
