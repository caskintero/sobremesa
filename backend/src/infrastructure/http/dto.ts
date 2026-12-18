import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator'

export class CreateCustomerDto {
  @ApiProperty({ example: 'Ada Lopez' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  fullName!: string

  @ApiProperty({ example: 'ada@example.com' })
  @IsEmail()
  email!: string

  @ApiProperty({ example: '3001234567' })
  @IsString()
  @MinLength(7)
  @MaxLength(20)
  phone!: string
}

export class CreateDeliveryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  customerId!: string

  @ApiProperty({ example: 'Calle 10 20 30' })
  @IsString()
  @MinLength(5)
  @MaxLength(120)
  addressLine!: string

  @ApiProperty({ example: 'Bogota' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  city!: string

  @ApiProperty({ example: 'Cundinamarca' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  region!: string

  @ApiProperty({ example: '110111' })
  @IsString()
  @MinLength(4)
  @MaxLength(10)
  postalCode!: string
}

export class UpdateDeliveryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(120)
  addressLine?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  city?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  region?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(10)
  postalCode?: string
}

export class CreateTransactionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  customerId!: string

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  deliveryId!: string

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string

  @ApiProperty({ example: 1, minimum: 1, maximum: 10 })
  @IsInt()
  @Min(1)
  @Max(10)
  quantity!: number
}

export class CardDto {
  @ApiProperty({ example: '4242424242424242' })
  @IsString()
  @MinLength(13)
  @MaxLength(19)
  number!: string

  @ApiProperty({ example: '123' })
  @IsString()
  @MinLength(3)
  @MaxLength(4)
  cvc!: string

  @ApiProperty({ example: '12' })
  @IsString()
  @MinLength(2)
  @MaxLength(2)
  expMonth!: string

  @ApiProperty({ example: '30' })
  @IsString()
  @MinLength(2)
  @MaxLength(2)
  expYear!: string

  @ApiProperty({ example: 'Ada Lopez' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  cardHolder!: string
}

export class PayDto {
  @ApiProperty({ type: CardDto })
  @ValidateNested()
  @Type(() => CardDto)
  card!: CardDto

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(12)
  installments!: number

  @ApiProperty({ example: true })
  @IsBoolean()
  @Equals(true)
  acceptedTerms!: boolean

  @ApiProperty({ example: true })
  @IsBoolean()
  @Equals(true)
  acceptedPersonalData!: boolean
}
