import { isValidWebhookSignature } from './webhook-signature.js';

const secret = 'segredo-do-webhook-usado-nos-testes';
const now = new Date('2026-10-14T12:00:00Z');
const timestamp = '1791979200';
const body = Buffer.from('{"decision":"APPROVED","reason":"Aprovação"}');

// Calculada fora do código, com o openssl:
// printf '%s' '<timestamp>.<corpo>' | openssl dgst -sha256 -hmac '<segredo>'
const signature =
  'sha256=3d7f494a508c1aca63c128679fc40aaff3c28b6f5cfebbee05455230b4e1d25f';

const valid = { secret, now, timestamp, body, signature };
const secondsFromNow = (seconds: number) =>
  new Date(now.getTime() + seconds * 1000);

describe('isValidWebhookSignature', () => {
  it('aceita a assinatura calculada sobre o timestamp e o corpo', () => {
    expect(isValidWebhookSignature(valid)).toBe(true);
  });

  it.each([-300, 300])('aceita um relógio com %i s de diferença', (seconds) => {
    expect(
      isValidWebhookSignature({ ...valid, now: secondsFromNow(seconds) }),
    ).toBe(true);
  });

  it.each([-301, 301])('recusa um relógio com %i s de diferença', (seconds) => {
    expect(
      isValidWebhookSignature({ ...valid, now: secondsFromNow(seconds) }),
    ).toBe(false);
  });

  it.each<[string, Partial<typeof valid>]>([
    ['outro segredo', { secret: 'outro-segredo' }],
    [
      'o corpo alterado',
      { body: Buffer.from('{"decision":"REJECTED","reason":"Aprovação"}') },
    ],
    [
      'o mesmo JSON com outros bytes',
      { body: Buffer.from('{"decision": "APPROVED","reason":"Aprovação"}') },
    ],
    ['o timestamp trocado por um mais novo', { timestamp: '1791979201' }],
    ['o timestamp que não é um número', { timestamp: 'agora' }],
    ['a assinatura sem o prefixo sha256=', { signature: signature.slice(7) }],
    ['a assinatura cortada', { signature: signature.slice(0, -2) }],
  ])('recusa %s', (_case, change) => {
    expect(isValidWebhookSignature({ ...valid, ...change })).toBe(false);
  });

  it.each(['timestamp', 'signature', 'body'])('recusa sem %s', (field) => {
    expect(isValidWebhookSignature({ ...valid, [field]: undefined })).toBe(
      false,
    );
  });
});
