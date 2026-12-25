import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDefined,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { AddPartDto } from './add-items.dto.js';

export class OrderCustomerDto {
  @ApiProperty({
    example: '529.982.247-25',
    description: 'CPF ou CNPJ, com ou sem pontuação',
  })
  @IsString()
  @IsNotEmpty({ message: 'Informe o CPF ou CNPJ' })
  document!: string;

  @ApiPropertyOptional({
    example: 'Maria da Silva',
    description: 'Obrigatório só para cliente novo',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome' })
  name?: string;

  @ApiPropertyOptional({ example: 'maria@exemplo.com', nullable: true })
  @IsOptional()
  @IsEmail({}, { message: 'Informe um e-mail válido' })
  email?: string | null;

  @ApiPropertyOptional({ example: '(11) 98765-4321', nullable: true })
  @IsOptional()
  @IsString()
  phone?: string | null;
}

export class OrderVehicleDto {
  @ApiProperty({
    example: 'BRA2E19',
    description: 'Placa no padrão antigo (ABC-1234) ou Mercosul (ABC1D23)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Informe a placa' })
  plate!: string;

  @ApiPropertyOptional({
    example: 'Volkswagen',
    maxLength: 60,
    description: 'Obrigatório só para veículo novo',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Informe a marca' })
  @MaxLength(60, { message: 'A marca deve ter no máximo 60 caracteres' })
  brand?: string;

  @ApiPropertyOptional({
    example: 'Gol',
    maxLength: 60,
    description: 'Obrigatório só para veículo novo',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Informe o modelo' })
  @MaxLength(60, { message: 'O modelo deve ter no máximo 60 caracteres' })
  model?: string;

  @ApiPropertyOptional({
    example: 2020,
    description: 'Obrigatório só para veículo novo',
  })
  @IsOptional()
  @IsInt({ message: 'O ano deve ser um número inteiro' })
  year?: number;
}

export class OpenServiceOrderDto {
  @ApiProperty({
    type: OrderCustomerDto,
    description: 'Documento obrigatório, nome só para cliente novo',
  })
  @IsDefined({ message: 'Informe os dados do cliente' })
  @ValidateNested()
  @Type(() => OrderCustomerDto)
  customer!: OrderCustomerDto;

  @ApiProperty({
    type: OrderVehicleDto,
    description: 'Placa obrigatória, marca, modelo e ano só para veículo novo',
  })
  @IsDefined({ message: 'Informe os dados do veículo' })
  @ValidateNested()
  @Type(() => OrderVehicleDto)
  vehicle!: OrderVehicleDto;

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
