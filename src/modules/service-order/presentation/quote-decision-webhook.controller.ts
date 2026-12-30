import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { RateLimit } from '../../../shared/infrastructure/http/rate-limit.js';
import { Public } from '../../auth/presentation/decorators.js';
import { ReceiveQuoteDecisionUseCase } from '../application/receive-quote-decision.use-case.js';
import { QuoteDecisionWebhookDto } from './dto/quote-decision-webhook.dto.js';
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  WebhookSignatureGuard,
} from './webhook-signature.guard.js';

const WEBHOOK_RATE_LIMIT = 60;

@ApiTags('Webhooks')
@Public()
@UseGuards(WebhookSignatureGuard)
@RateLimit(WEBHOOK_RATE_LIMIT)
@Controller('webhooks/quote-decisions')
export class QuoteDecisionWebhookController {
  constructor(
    private readonly receiveQuoteDecision: ReceiveQuoteDecisionUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Recebe de um sistema externo a decisão do cliente',
    description:
      'Não usa JWT: a requisição é assinada com HMAC-SHA256 e o segredo compartilhado (QUOTE_WEBHOOK_SECRET). O conteúdo assinado é "{timestamp}.{corpo}", com os bytes exatos do corpo enviado.',
  })
  @ApiHeader({
    name: TIMESTAMP_HEADER,
    required: true,
    description: 'Momento do envio. Vale por 5 minutos',
  })
  @ApiHeader({
    name: SIGNATURE_HEADER,
    required: true,
    description: 'sha256= seguido do HMAC em hexadecimal',
  })
  @ApiNoContentResponse({
    description: 'Decisão registrada, ou evento repetido que já tinha sido',
  })
  @ApiBadRequestResponse({ description: 'Corpo inválido' })
  @ApiUnauthorizedResponse({
    description: 'Assinatura ausente, inválida ou vencida',
  })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  @ApiConflictResponse({
    description: 'A OS não aguarda aprovação ou a versão não é a pendente',
  })
  receive(@Body() dto: QuoteDecisionWebhookDto): Promise<void> {
    return this.receiveQuoteDecision.execute(dto);
  }
}
