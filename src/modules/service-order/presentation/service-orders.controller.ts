import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Role } from '../../auth/domain/role.js';
import { Roles } from '../../auth/presentation/decorators.js';
import { AddPartToOrderUseCase } from '../application/add-part-to-order.use-case.js';
import { AddServiceToOrderUseCase } from '../application/add-service-to-order.use-case.js';
import { ApproveQuoteUseCase } from '../application/approve-quote.use-case.js';
import { ConcludeDiagnosisUseCase } from '../application/conclude-diagnosis.use-case.js';
import { DeliverServiceOrderUseCase } from '../application/deliver-service-order.use-case.js';
import { FinishServiceOrderUseCase } from '../application/finish-service-order.use-case.js';
import { GetServiceOrderStatusUseCase } from '../application/get-service-order-status.use-case.js';
import { GetServiceOrderUseCase } from '../application/get-service-order.use-case.js';
import {
  type ListServiceOrdersOutput,
  ListServiceOrdersUseCase,
} from '../application/list-service-orders.use-case.js';
import { OpenServiceOrderUseCase } from '../application/open-service-order.use-case.js';
import { RegisterAdditionalRepairUseCase } from '../application/register-additional-repair.use-case.js';
import { RejectQuoteUseCase } from '../application/reject-quote.use-case.js';
import type {
  ServiceOrderOutput,
  ServiceOrderStatusOutput,
} from '../application/service-order.output.js';
import { StartDiagnosisUseCase } from '../application/start-diagnosis.use-case.js';
import { AddPartDto, AddServiceDto } from './dto/add-items.dto.js';
import { AdditionalRepairDto } from './dto/additional-repair.dto.js';
import { ListServiceOrdersQueryDto } from './dto/list-service-orders.query.dto.js';
import { OpenServiceOrderDto } from './dto/open-service-order.dto.js';
import { QuoteDecisionDto, RejectQuoteDto } from './dto/quote-decision.dto.js';
import {
  ServiceOrderPageResponseDto,
  ServiceOrderResponseDto,
  ServiceOrderStatusResponseDto,
} from './dto/service-order-response.dto.js';

@ApiTags('Ordens de serviço')
@ApiBearerAuth()
@Controller('service-orders')
export class ServiceOrdersController {
  constructor(
    private readonly openServiceOrder: OpenServiceOrderUseCase,
    private readonly getServiceOrder: GetServiceOrderUseCase,
    private readonly getServiceOrderStatus: GetServiceOrderStatusUseCase,
    private readonly startDiagnosis: StartDiagnosisUseCase,
    private readonly addService: AddServiceToOrderUseCase,
    private readonly addPart: AddPartToOrderUseCase,
    private readonly concludeDiagnosis: ConcludeDiagnosisUseCase,
    private readonly approveQuote: ApproveQuoteUseCase,
    private readonly rejectQuote: RejectQuoteUseCase,
    private readonly registerAdditionalRepair: RegisterAdditionalRepairUseCase,
    private readonly finishServiceOrder: FinishServiceOrderUseCase,
    private readonly deliverServiceOrder: DeliverServiceOrderUseCase,
    private readonly listServiceOrders: ListServiceOrdersUseCase,
  ) {}

  @Post()
  @Roles(Role.ATTENDANT, Role.MANAGER)
  @ApiOperation({
    summary:
      'Abre uma OS como Recebida, cadastrando cliente e veículo se necessário, com os serviços e peças pedidos',
  })
  @ApiCreatedResponse({
    type: ServiceOrderResponseDto,
    headers: {
      Location: {
        description: 'Endereço da OS criada',
        schema: { type: 'string', example: '/service-orders/{id}' },
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'Dados insuficientes para cadastrar cliente ou veículo, ou item inválido',
  })
  @ApiNotFoundResponse({ description: 'Serviço ou peça não encontrado' })
  @ApiConflictResponse({
    description:
      'Veículo com OS aberta ou de outro cliente, ou peça indisponível em estoque',
  })
  async open(
    @Body() dto: OpenServiceOrderDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ServiceOrderOutput> {
    const order = await this.openServiceOrder.execute(dto);
    response.location(`/service-orders/${order.id}`);
    return order;
  }

  @Get()
  @ApiOperation({
    summary:
      'Lista as OS em andamento: Em execução, Aguardando aprovação, Em diagnóstico e Recebida, da mais antiga para a mais nova',
  })
  @ApiOkResponse({ type: ServiceOrderPageResponseDto })
  @ApiBadRequestResponse({ description: 'Filtro ou paginação inválidos' })
  list(
    @Query() query: ListServiceOrdersQueryDto,
  ): Promise<ListServiceOrdersOutput> {
    return this.listServiceOrders.execute({
      status: query.status,
      customerId: query.customerId,
      openedFrom: query.openedFrom,
      openedTo: query.openedTo,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalha a OS com itens, orçamento e histórico' })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderOutput> {
    return this.getServiceOrder.execute(id);
  }

  @Get(':id/status')
  @ApiOperation({ summary: 'Consulta só o status atual da OS' })
  @ApiOkResponse({ type: ServiceOrderStatusResponseDto })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  status(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ServiceOrderStatusOutput> {
    return this.getServiceOrderStatus.execute(id);
  }

  @Post(':id/start-diagnosis')
  @Roles(Role.MECHANIC, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Inicia o diagnóstico de uma OS recebida' })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  @ApiConflictResponse({ description: 'A OS não está Recebida' })
  diagnose(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ServiceOrderOutput> {
    return this.startDiagnosis.execute(id);
  }

  @Post(':id/services')
  @Roles(Role.MECHANIC, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Inclui um serviço do catálogo no diagnóstico' })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS ou serviço não encontrado' })
  @ApiConflictResponse({ description: 'A OS não está Em diagnóstico' })
  includeService(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddServiceDto,
  ): Promise<ServiceOrderOutput> {
    return this.addService.execute({
      serviceOrderId: id,
      serviceId: dto.serviceId,
    });
  }

  @Post(':id/parts')
  @Roles(Role.MECHANIC, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Inclui uma peça no diagnóstico, com baixa no estoque',
  })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS ou peça não encontrada' })
  @ApiConflictResponse({
    description: 'Peça indisponível em estoque ou OS fora do diagnóstico',
  })
  includePart(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddPartDto,
  ): Promise<ServiceOrderOutput> {
    return this.addPart.execute({
      serviceOrderId: id,
      partId: dto.partId,
      quantity: dto.quantity,
    });
  }

  @Post(':id/conclude-diagnosis')
  @Roles(Role.MECHANIC, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Conclui o diagnóstico, gera o orçamento e avisa o cliente',
  })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  @ApiConflictResponse({
    description: 'A OS não está Em diagnóstico ou não tem itens',
  })
  conclude(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ServiceOrderOutput> {
    return this.concludeDiagnosis.execute(id);
  }

  @Post(':id/approve-quote')
  @Roles(Role.ATTENDANT, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Registra a aprovação do orçamento e inicia a execução',
  })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  @ApiConflictResponse({
    description: 'A OS não aguarda aprovação ou a versão não é a pendente',
  })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QuoteDecisionDto,
  ): Promise<ServiceOrderOutput> {
    return this.approveQuote.execute({
      serviceOrderId: id,
      version: dto.version,
    });
  }

  @Post(':id/reject-quote')
  @Roles(Role.ATTENDANT, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Registra a rejeição, estorna as peças e finaliza sem execução',
  })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  @ApiConflictResponse({
    description: 'A OS não aguarda aprovação ou a versão não é a pendente',
  })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectQuoteDto,
  ): Promise<ServiceOrderOutput> {
    return this.rejectQuote.execute({
      serviceOrderId: id,
      version: dto.version,
      reason: dto.reason,
    });
  }

  @Post(':id/additional-repair')
  @Roles(Role.MECHANIC, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Registra um reparo adicional, com baixa no estoque e novo orçamento',
  })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiBadRequestResponse({ description: 'Nenhum serviço ou peça informado' })
  @ApiNotFoundResponse({ description: 'OS, serviço ou peça não encontrado' })
  @ApiConflictResponse({
    description: 'A OS não está Em execução ou uma peça está sem saldo',
  })
  additionalRepair(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdditionalRepairDto,
  ): Promise<ServiceOrderOutput> {
    return this.registerAdditionalRepair.execute({
      serviceOrderId: id,
      services: dto.services,
      parts: dto.parts?.map((part) => ({
        partId: part.partId,
        quantity: part.quantity,
      })),
    });
  }

  @Post(':id/finish')
  @Roles(Role.MECHANIC, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Finaliza a execução e avisa o cliente' })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  @ApiConflictResponse({ description: 'A OS não está Em execução' })
  finish(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderOutput> {
    return this.finishServiceOrder.execute(id);
  }

  @Post(':id/deliver')
  @Roles(Role.ATTENDANT, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Registra a entrega do veículo ao cliente' })
  @ApiOkResponse({ type: ServiceOrderResponseDto })
  @ApiNotFoundResponse({ description: 'OS não encontrada' })
  @ApiConflictResponse({ description: 'A OS não está Finalizada' })
  deliver(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderOutput> {
    return this.deliverServiceOrder.execute(id);
  }
}
