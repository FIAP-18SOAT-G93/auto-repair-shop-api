import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import type { QuoteDecision } from '../../domain/quote.js';
import { RejectQuoteDto } from './quote-decision.dto.js';

const DECISIONS: QuoteDecision[] = ['APPROVED', 'REJECTED'];

export class QuoteDecisionWebhookDto extends RejectQuoteDto {
  @ApiProperty({
    example: 'evt_01JB2Q8Z6V',
    maxLength: 100,
    description:
      'Identificador do evento no sistema externo. O reenvio usa o mesmo valor',
  })
  @IsString({ message: 'Informe o eventId' })
  @IsNotEmpty({ message: 'Informe o eventId' })
  @MaxLength(100, { message: 'O eventId deve ter no máximo 100 caracteres' })
  eventId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'Informe um serviceOrderId válido (UUID)' })
  serviceOrderId!: string;

  @ApiProperty({ enum: DECISIONS })
  @IsIn(DECISIONS, { message: 'A decisão deve ser APPROVED ou REJECTED' })
  decision!: QuoteDecision;
}
