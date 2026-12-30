import { applyDecorators, UseGuards } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { ApiTooManyRequestsResponse } from '@nestjs/swagger';
import {
  Throttle,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler';
import type { Env } from '../config/env.validation.js';

const ONE_MINUTE_IN_MS = 60_000;

export const rateLimitOptions = (
  config: ConfigService<Env, true>,
): ThrottlerModuleOptions => ({
  throttlers: [
    {
      limit: config.get('LOGIN_RATE_LIMIT', { infer: true }),
      ttl: ONE_MINUTE_IN_MS,
    },
  ],
  errorMessage: 'Muitas requisições. Aguarde um minuto e tente de novo',
});

/**
 * Limita as requisições por minuto de cada IP na rota. Sem o limite informado,
 * vale o LOGIN_RATE_LIMIT.
 */
export const RateLimit = (limitPerMinute?: number) =>
  applyDecorators(
    UseGuards(ThrottlerGuard),
    Throttle({ default: { limit: limitPerMinute } }),
    ApiTooManyRequestsResponse({
      description: 'Muitas requisições do mesmo IP em um minuto',
    }),
  );
