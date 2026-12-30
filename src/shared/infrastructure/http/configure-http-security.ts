import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { Env } from '../config/env.validation.js';

export function configureHttpSecurity(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.set('trust proxy', config.get('TRUST_PROXY_HOPS', { infer: true }));

  app.use(
    helmet({
      contentSecurityPolicy: {
        // Forçaria HTTPS nos arquivos do Swagger, que não abriria por HTTP.
        directives: { upgradeInsecureRequests: null },
      },
    }),
  );

  const origins = config.get('CORS_ORIGINS', { infer: true });
  if (origins.length > 0) app.enableCors({ origin: origins });
}
