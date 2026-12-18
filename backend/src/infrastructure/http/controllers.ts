import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { CheckoutFacade } from '../../application/checkout'
import { POOL } from '../config'
import { Queryable } from '../persistence/mappers'
import { CreateCustomerDto, CreateDeliveryDto, CreateTransactionDto, PayDto, UpdateDeliveryDto } from './dto'
import { unwrap } from './unwrap'

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly checkout: CheckoutFacade) {}

  @Get()
  @ApiOperation({ summary: 'List products and stock' })
  async list() {
    return unwrap(await this.checkout.listProducts())
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one product' })
  async get(@Param('id', new ParseUUIDPipe()) id: string) {
    return unwrap(await this.checkout.getProduct(id))
  }
}

@ApiTags('catalog')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly checkout: CheckoutFacade) {}

  @Get()
  @ApiOperation({ summary: 'Products plus the fee schedule used at checkout' })
  async get() {
    return unwrap(await this.checkout.getCatalog())
  }
}

@ApiTags('policies')
@Controller('policies')
export class PoliciesController {
  constructor(private readonly checkout: CheckoutFacade) {}

  @Get()
  @ApiOperation({ summary: 'Permalink of the contracts the buyer must accept' })
  async get() {
    return unwrap(await this.checkout.getPolicies())
  }
}

@ApiTags('customers')
@Controller('customers')
export class CustomersController {
  constructor(private readonly checkout: CheckoutFacade) {}

  @Post()
  @ApiOperation({ summary: 'Store the buyer contact data' })
  async create(@Body() dto: CreateCustomerDto) {
    return unwrap(await this.checkout.createCustomer(dto))
  }

  @Get(':id')
  @ApiOperation({ summary: 'Read a buyer' })
  async get(@Param('id', new ParseUUIDPipe()) id: string) {
    return unwrap(await this.checkout.getCustomer(id))
  }
}

@ApiTags('deliveries')
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly checkout: CheckoutFacade) {}

  @Post()
  @ApiOperation({ summary: 'Store a delivery address' })
  async create(@Body() dto: CreateDeliveryDto) {
    return unwrap(await this.checkout.createDelivery(dto))
  }

  @Get()
  @ApiOperation({ summary: 'List deliveries, optionally by customer' })
  async list(@Query('customerId') customerId?: string) {
    return unwrap(await this.checkout.listDeliveries(customerId))
  }

  @Get(':id')
  @ApiOperation({ summary: 'Read a delivery' })
  async get(@Param('id', new ParseUUIDPipe()) id: string) {
    return unwrap(await this.checkout.getDelivery(id))
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Correct a pending delivery address' })
  async update(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateDeliveryDto) {
    return unwrap(await this.checkout.updateDelivery(id, dto))
  }
}

@ApiTags('transactions')
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly checkout: CheckoutFacade) {}

  @Post()
  @ApiOperation({ summary: 'Create a pending transaction and return its number' })
  async create(@Body() dto: CreateTransactionDto) {
    return unwrap(await this.checkout.createPending(dto))
  }

  @Get()
  @ApiOperation({ summary: 'List transactions, optionally by customer' })
  async list(@Query('customerId') customerId?: string) {
    return unwrap(await this.checkout.listTransactions(customerId))
  }

  @Get(':id')
  @ApiOperation({ summary: 'Read a transaction and sync a pending provider result' })
  async get(@Param('id', new ParseUUIDPipe()) id: string) {
    return unwrap(await this.checkout.getTransaction(id))
  }

  @Post(':id/payments')
  @ApiOperation({ summary: 'Pay a pending transaction with a card' })
  async pay(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: PayDto) {
    return unwrap(await this.checkout.pay(id, dto))
  }
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@Inject(POOL) private readonly db: Queryable) {}

  @Get()
  @ApiOperation({ summary: 'Database connectivity' })
  async get() {
    await this.db.query('SELECT 1')
    return { status: 'ok' }
  }
}
