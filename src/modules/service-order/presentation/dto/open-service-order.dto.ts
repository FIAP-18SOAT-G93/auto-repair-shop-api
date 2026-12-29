import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { AddPartDto } from './add-items.dto.js';

export class OpenServiceOrderDto {
  @ApiProperty({
    example: '529.982.247-25',
    description: 'CPF ou CNPJ de um cliente cadastrado, com ou sem pontuação',
  })
  @IsString()
  @IsNotEmpty({ message: 'Informe o CPF ou CNPJ do cliente' })
  customerDocument!: string;

  @ApiProperty({
    example: 'BRA2E19',
    description: 'Placa de um veículo cadastrado para o cliente',
  })
  @IsString()
  @IsNotEmpty({ message: 'Informe a placa do veículo' })
  vehiclePlate!: string;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'Serviços do catálogo pedidos na abertura',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('all', {
    each: true,
    message: 'Cada serviço deve ser um id válido (UUID)',
  })
  services?: string[];

  @ApiPropertyOptional({
    type: [AddPartDto],
    description: 'Peças e insumos pedidos na abertura, com baixa no estoque',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddPartDto)
  parts?: AddPartDto[];
}
