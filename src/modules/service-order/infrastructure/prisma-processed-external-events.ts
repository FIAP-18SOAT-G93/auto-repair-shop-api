import { Injectable } from '@nestjs/common';
import { PrismaTransactionHost } from '../../../shared/infrastructure/database/prisma-transaction-host.js';
import { ProcessedExternalEvents } from '../application/ports/processed-external-events.js';

@Injectable()
export class PrismaProcessedExternalEvents implements ProcessedExternalEvents {
  constructor(private readonly host: PrismaTransactionHost) {}

  async register(eventId: string): Promise<boolean> {
    const { count } = await this.host.client.processedExternalEvent.createMany({
      data: [{ eventId }],
      skipDuplicates: true,
    });
    return count === 1;
  }
}
