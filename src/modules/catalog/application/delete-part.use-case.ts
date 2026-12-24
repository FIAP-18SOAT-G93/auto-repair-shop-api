import { PartRepository } from '../domain/part.repository.js';

export class DeletePartUseCase {
  constructor(private readonly parts: PartRepository) {}

  execute(id: string): Promise<void> {
    return this.parts.delete(id);
  }
}
