import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  type RawBodyRequest,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Env } from '../../../shared/infrastructure/config/env.validation.js';
import { isValidWebhookSignature } from './webhook-signature.js';

export const TIMESTAMP_HEADER = 'X-Webhook-Timestamp';
export const SIGNATURE_HEADER = 'X-Webhook-Signature';

@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<RawBodyRequest<Request>>();
    const isValid = isValidWebhookSignature({
      secret: this.config.get('QUOTE_WEBHOOK_SECRET', { infer: true }),
      now: new Date(),
      timestamp: request.get(TIMESTAMP_HEADER),
      signature: request.get(SIGNATURE_HEADER),
      body: request.rawBody,
    });
    if (!isValid) {
      throw new UnauthorizedException('Assinatura do webhook inválida');
    }
    return true;
  }
}
