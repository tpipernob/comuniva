import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module';
import type { EnvConfig } from './config/env.schema';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const configService = app.get<ConfigService<EnvConfig, true>>(ConfigService);

  app.use(compression());
  app.use(helmet());
  app.enableCors({
    origin: configService.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
    maxAge: 86400,
  });
  app.setGlobalPrefix('api/v1');

  if (configService.get('ENABLE_SWAGGER', { infer: true })) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Comuniva API')
      .setDescription('API REST modular do sistema de gestão Comuniva')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  app.enableShutdownHooks();

  const port = configService.get('PORT', { infer: true });
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
