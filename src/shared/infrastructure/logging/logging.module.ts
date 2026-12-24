import { Module } from '@nestjs/common';
import { ApplicationLogger } from '../../application/application-logger.js';
import { NestApplicationLogger } from './nest-application-logger.js';

@Module({
  providers: [{ provide: ApplicationLogger, useClass: NestApplicationLogger }],
  exports: [ApplicationLogger],
})
export class LoggingModule {}
