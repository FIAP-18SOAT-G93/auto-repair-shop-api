import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import { UnitOfWork } from '../../application/unit-of-work.js';
import { PrismaService } from './prisma.service.js';
import { PrismaTransactionHost } from './prisma-transaction-host.js';

type AfterCommitAction = () => Promise<void>;

@Injectable()
export class PrismaUnitOfWork implements UnitOfWork {
  readonly #afterCommit = new AsyncLocalStorage<AfterCommitAction[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly host: PrismaTransactionHost,
  ) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.host.isInTransaction) {
      return work();
    }
    const actions: AfterCommitAction[] = [];
    const result = await this.prisma.$transaction((tx) =>
      this.#afterCommit.run(actions, () => this.host.runWith(tx, work)),
    );
    for (const action of actions) {
      await action();
    }
    return result;
  }

  afterCommit(action: AfterCommitAction): void {
    const actions = this.#afterCommit.getStore();
    if (!actions) {
      throw new Error('afterCommit() só pode ser chamado dentro de run()');
    }
    actions.push(action);
  }
}
