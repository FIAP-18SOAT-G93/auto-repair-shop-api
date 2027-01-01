import { validateEnv } from './env.validation.js';

const validEnv = {
  NODE_ENV: 'test',
  PORT: '4000',
  DB_HOST: 'localhost',
  DB_PORT: '5433',
  DB_USER: 'postgres',
  DB_PASSWORD: 'postgres',
  DB_NAME: 'auto_repair_shop',
  JWT_SECRET: 'a'.repeat(32),
  JWT_EXPIRES_IN: '15m',
  QUOTE_WEBHOOK_SECRET: 'b'.repeat(32),
};

describe('validateEnv', () => {
  it('aceita um ambiente válido', () => {
    const env = validateEnv(validEnv);

    expect(env.NODE_ENV).toBe('test');
    expect(env.PORT).toBe(4000);
    expect(env.DB_HOST).toBe('localhost');
    expect(env.DB_PORT).toBe(5433);
    expect(env.JWT_EXPIRES_IN).toBe('15m');
  });

  it('aplica valores padrão para NODE_ENV, PORT e DB_PORT', () => {
    const env: Record<string, unknown> = { ...validEnv };
    delete env.NODE_ENV;
    delete env.PORT;
    delete env.DB_PORT;

    const parsed = validateEnv(env);

    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.PORT).toBe(3000);
    expect(parsed.DB_PORT).toBe(5432);
  });

  it('limita o pool do banco a 10 conexões por padrão', () => {
    expect(validateEnv(validEnv).DB_POOL_MAX).toBe(10);
    expect(validateEnv({ ...validEnv, DB_POOL_MAX: '5' }).DB_POOL_MAX).toBe(5);
  });

  it('rejeita um pool sem conexões', () => {
    expect(() => validateEnv({ ...validEnv, DB_POOL_MAX: '0' })).toThrow(
      /DB_POOL_MAX deve ser no mínimo 1/,
    );
  });

  it('rejeita NODE_ENV desconhecido', () => {
    expect(() =>
      validateEnv({ ...validEnv, NODE_ENV: 'desconhecido' }),
    ).toThrow(/NODE_ENV deve ser/);
  });

  it.each(['PORT', 'DB_PORT'])('rejeita %s fora do intervalo', (key) => {
    expect(() => validateEnv({ ...validEnv, [key]: '70000' })).toThrow(
      new RegExp(`${key} deve estar entre 1 e 65535`),
    );
  });

  it('rejeita PORT não inteiro', () => {
    expect(() => validateEnv({ ...validEnv, PORT: '3000.5' })).toThrow(
      /PORT deve ser um número inteiro/,
    );
  });

  it.each([
    'DB_HOST',
    'DB_USER',
    'DB_PASSWORD',
    'DB_NAME',
    'JWT_SECRET',
    'QUOTE_WEBHOOK_SECRET',
  ])('rejeita quando %s está ausente', (key) => {
    const env: Record<string, unknown> = { ...validEnv };
    delete env[key];

    expect(() => validateEnv(env)).toThrow(new RegExp(`${key} é obrigatória`));
  });

  it.each(['JWT_SECRET', 'QUOTE_WEBHOOK_SECRET'])(
    'rejeita %s com menos de 32 caracteres',
    (key) => {
      expect(() => validateEnv({ ...validEnv, [key]: 'curto' })).toThrow(
        new RegExp(`${key} deve ter pelo menos 32 caracteres`),
      );
    },
  );

  it('rejeita JWT_EXPIRES_IN em formato inválido', () => {
    expect(() =>
      validateEnv({ ...validEnv, JWT_EXPIRES_IN: 'uma hora' }),
    ).toThrow(/JWT_EXPIRES_IN deve estar no formato/);
  });

  describe('proteções HTTP', () => {
    it('por padrão, não libera outra origem nem confia em proxy', () => {
      expect(validateEnv(validEnv)).toMatchObject({
        CORS_ORIGINS: [],
        TRUST_PROXY_HOPS: 0,
        LOGIN_RATE_LIMIT: 10,
      });
    });

    it('separa as origens por vírgula e ignora os espaços', () => {
      const env = validateEnv({
        ...validEnv,
        CORS_ORIGINS: 'https://painel.exemplo.com, http://localhost:5173',
      });

      expect(env.CORS_ORIGINS).toEqual([
        'https://painel.exemplo.com',
        'http://localhost:5173',
      ]);
    });

    it.each([
      '*',
      'painel.exemplo.com',
      'https://painel.exemplo.com/',
      'https://painel.exemplo.com/app',
    ])('rejeita a origem %s', (origin) => {
      expect(() => validateEnv({ ...validEnv, CORS_ORIGINS: origin })).toThrow(
        /CORS_ORIGINS deve ter origens/,
      );
    });

    it.each([
      ['TRUST_PROXY_HOPS', '-1', /TRUST_PROXY_HOPS deve ser no mínimo 0/],
      ['TRUST_PROXY_HOPS', 'true', /TRUST_PROXY_HOPS deve ser um número/],
      ['LOGIN_RATE_LIMIT', '0', /LOGIN_RATE_LIMIT deve ser no mínimo 1/],
    ])('rejeita %s=%s', (key, value, message) => {
      expect(() => validateEnv({ ...validEnv, [key]: value })).toThrow(message);
    });
  });

  describe('envio de e-mail', () => {
    const smtp = {
      SMTP_HOST: 'smtp.exemplo.com',
      MAIL_FROM: 'Oficina <oficina@exemplo.com>',
    };

    it('é opcional: sem as variáveis, ou com elas vazias, o ambiente é válido', () => {
      expect(validateEnv(validEnv).SMTP_HOST).toBeUndefined();
      expect(
        validateEnv({ ...validEnv, SMTP_HOST: '', SMTP_USER: '' }).SMTP_HOST,
      ).toBeUndefined();
    });

    it('usa a porta 587 por padrão', () => {
      expect(validateEnv({ ...validEnv, ...smtp })).toMatchObject({
        ...smtp,
        SMTP_PORT: 587,
      });
    });

    it('exige o remetente quando há servidor', () => {
      expect(() =>
        validateEnv({ ...validEnv, SMTP_HOST: smtp.SMTP_HOST }),
      ).toThrow(/MAIL_FROM é obrigatória/);
    });

    it.each(['SMTP_USER', 'SMTP_PASSWORD'])('rejeita só %s', (key) => {
      expect(() =>
        validateEnv({ ...validEnv, ...smtp, [key]: 'oficina' }),
      ).toThrow(/devem ser informadas juntas/);
    });
  });
});
