import { ServiceUnavailableException } from '@nestjs/common';
import type { PrismaTransactionHost } from '../shared/infrastructure/database/prisma-transaction-host.js';
import { HealthController } from './health.controller.js';

function setup(databaseAnswer: () => Promise<unknown>) {
  const queryRaw = vi.fn(databaseAnswer);
  const host = { client: { $queryRaw: queryRaw } };
  const controller = new HealthController(
    host as unknown as PrismaTransactionHost,
  );
  return { controller, queryRaw };
}

const databaseUp = () => Promise.resolve([{ '?column?': 1 }]);
const databaseDown = () => Promise.reject(new Error('conexão recusada'));

describe('HealthController', () => {
  describe('live', () => {
    it('responde ok sem consultar o banco', () => {
      const { controller, queryRaw } = setup(databaseDown);

      expect(controller.live()).toEqual({ status: 'ok' });
      expect(queryRaw).not.toHaveBeenCalled();
    });
  });

  describe('ready', () => {
    it('responde ok quando o banco responde', async () => {
      const { controller } = setup(databaseUp);

      await expect(controller.ready()).resolves.toEqual({ status: 'ok' });
    });

    it('responde 503 quando o banco não responde', async () => {
      const { controller } = setup(databaseDown);

      await expect(controller.ready()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
