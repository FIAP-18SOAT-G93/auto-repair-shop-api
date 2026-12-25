import { Quantity } from '../../../shared/domain/quantity.js';
import type { NewPartItem, NewServiceItem } from '../domain/service-order.js';
import type { PartStock } from './ports/part-stock.js';
import type { ServiceCatalog } from './ports/service-catalog.js';

export interface PartRequest {
  partId: string;
  quantity: number;
}

export interface RequestedPart {
  partId: string;
  quantity: Quantity;
}

export interface OrderItems {
  services: NewServiceItem[];
  parts: NewPartItem[];
}

/**
 * Valida as quantidades pedidas. Roda antes de qualquer consulta ou baixa,
 * para que uma quantidade inválida não chegue a mexer no estoque.
 */
export function toRequestedParts(
  parts: readonly PartRequest[] = [],
): RequestedPart[] {
  return parts.map(({ partId, quantity }) => ({
    partId,
    quantity: Quantity.of(quantity),
  }));
}

/**
 * Busca os serviços no catálogo e dá baixa nas peças, devolvendo os itens com
 * o preço do momento. Precisa rodar dentro da transação do caso de uso: se
 * uma peça estiver sem saldo, a baixa das anteriores é desfeita junto.
 */
export async function resolveOrderItems(
  serviceIds: readonly string[],
  parts: readonly RequestedPart[],
  catalog: ServiceCatalog,
  stock: PartStock,
): Promise<OrderItems> {
  const services: NewServiceItem[] = [];
  for (const serviceId of serviceIds) {
    const service = await catalog.getService(serviceId);
    services.push({
      serviceId: service.id,
      name: service.name,
      price: service.price,
    });
  }

  const resolvedParts: NewPartItem[] = [];
  for (const { partId, quantity } of parts) {
    const part = await stock.deduct(partId, quantity);
    resolvedParts.push({
      partId: part.id,
      name: part.name,
      unitPrice: part.unitPrice,
      quantity,
    });
  }

  return { services, parts: resolvedParts };
}
