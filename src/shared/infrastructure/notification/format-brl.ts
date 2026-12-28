import type { Money } from '../../domain/money.js';

const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatBrl(money: Money): string {
  return brl.format(money.toDecimal());
}
