import { UnitOfWork } from '../../../shared/application/unit-of-work.js';
import type { QuoteDecision } from '../domain/quote.js';
import { ApproveQuoteUseCase } from './approve-quote.use-case.js';
import { ProcessedExternalEvents } from './ports/processed-external-events.js';
import { RejectQuoteUseCase } from './reject-quote.use-case.js';

export interface ReceiveQuoteDecisionInput {
  eventId: string;
  serviceOrderId: string;
  version: number;
  decision: QuoteDecision;
  reason?: string | null;
}

export class ReceiveQuoteDecisionUseCase {
  constructor(
    private readonly processedEvents: ProcessedExternalEvents,
    private readonly approveQuote: ApproveQuoteUseCase,
    private readonly rejectQuote: RejectQuoteUseCase,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  execute({
    eventId,
    serviceOrderId,
    version,
    decision,
    reason,
  }: ReceiveQuoteDecisionInput): Promise<void> {
    return this.unitOfWork.run(async () => {
      const isNew = await this.processedEvents.register(eventId);
      if (!isNew) return;

      if (decision === 'APPROVED') {
        await this.approveQuote.execute({ serviceOrderId, version });
      } else {
        await this.rejectQuote.execute({ serviceOrderId, version, reason });
      }
    });
  }
}
