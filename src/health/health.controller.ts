import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../modules/auth/presentation/decorators.js';
import { PrismaTransactionHost } from '../shared/infrastructure/database/prisma-transaction-host.js';

interface HealthStatus {
  status: 'ok';
}

@ApiExcludeController()
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly host: PrismaTransactionHost) {}

  @Get('live')
  live(): HealthStatus {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<HealthStatus> {
    try {
      await this.host.client.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('Banco de dados indisponível');
    }
    return { status: 'ok' };
  }
}
