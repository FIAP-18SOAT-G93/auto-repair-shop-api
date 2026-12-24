import { ServiceRepository } from '../domain/service.repository.js';

export class DeleteServiceUseCase {
  constructor(private readonly services: ServiceRepository) {}

  execute(id: string): Promise<void> {
    return this.services.delete(id);
  }
}
