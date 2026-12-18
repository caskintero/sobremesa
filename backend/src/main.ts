import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { ValidationPipe } from '@nestjs/common'
import helmet from 'helmet'
import { AppModule } from './app.module'
import { readConfig } from './infrastructure/config'
import { AllExceptionsFilter } from './infrastructure/http/all-exceptions.filter'
import { originAllowed } from './infrastructure/http/origin'
import { NextFunction, Request, Response } from 'express'

async function bootstrap(): Promise<void> {
  const config = readConfig(process.env)
  if (!config.ok) throw new Error(config.error.message)

  const app = await NestFactory.create(AppModule)
  const originSecret = process.env.ORIGIN_VERIFY?.trim() ?? ''
  if (originSecret) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (originAllowed(req.header('x-origin-verify'), originSecret)) {
        next()
        return
      }
      res.status(403).json({ message: 'Forbidden' })
    })
  }
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.enableCors({
    origin: config.value.corsOrigin.split(',').map((origin) => origin.trim()),
    methods: ['GET', 'POST', 'PATCH'],
  })
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
  app.useGlobalFilters(new AllExceptionsFilter())
  app.setGlobalPrefix('api')
  const document = new DocumentBuilder()
    .setTitle('Sobremesa API')
    .setDescription('Catalog, customers, deliveries, and card checkout.')
    .setVersion('1.0')
    .build()
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, document))
  app.getHttpAdapter().getInstance().disable('x-powered-by')
  await app.listen(config.value.port)
}

bootstrap()
