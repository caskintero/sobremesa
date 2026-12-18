import { Module } from '@nestjs/common'
import { Pool } from 'pg'
import { CheckoutFacade } from './application/checkout'
import { AppConfig, CONFIG, POOL, poolConfig, readConfig } from './infrastructure/config'
import {
  CatalogController,
  CustomersController,
  DeliveriesController,
  HealthController,
  PoliciesController,
  ProductsController,
  TransactionsController,
} from './infrastructure/http/controllers'
import { HttpPaymentGateway } from './infrastructure/payments/gateway'
import { DatabaseBootstrap } from './infrastructure/persistence/bootstrap'
import {
  PgCustomerRepository,
  PgDeliveryRepository,
  PgProductRepository,
  PgTransactionRepository,
} from './infrastructure/persistence/repositories'

@Module({
  controllers: [
    ProductsController,
    CatalogController,
    PoliciesController,
    CustomersController,
    DeliveriesController,
    TransactionsController,
    HealthController,
  ],
  providers: [
    {
      provide: CONFIG,
      useFactory: () => {
        const config = readConfig(process.env)
        if (!config.ok) throw new Error(config.error.message)
        return config.value
      },
    },
    {
      provide: POOL,
      inject: [CONFIG],
      useFactory: (config: AppConfig) => new Pool(poolConfig(config.databaseUrl, config.databaseSsl)),
    },
    DatabaseBootstrap,
    PgProductRepository,
    PgCustomerRepository,
    PgDeliveryRepository,
    PgTransactionRepository,
    HttpPaymentGateway,
    {
      provide: CheckoutFacade,
      inject: [PgProductRepository, PgCustomerRepository, PgDeliveryRepository, PgTransactionRepository, HttpPaymentGateway, CONFIG],
      useFactory: (
        products: PgProductRepository,
        customers: PgCustomerRepository,
        deliveries: PgDeliveryRepository,
        transactions: PgTransactionRepository,
        gateway: HttpPaymentGateway,
        config: { paymentIntegritySecret: string },
      ) =>
        new CheckoutFacade(
          products,
          customers,
          deliveries,
          transactions,
          gateway,
          config.paymentIntegritySecret,
        ),
    },
  ],
})
export class AppModule {}
