import { Injectable, Logger } from '@nestjs/common';
import { ApplicationLogger } from '../../application/application-logger.js';

@Injectable()
export class NestApplicationLogger implements ApplicationLogger {
  warn(message: string, context: string): void {
    Logger.warn(message, context);
  }
}
