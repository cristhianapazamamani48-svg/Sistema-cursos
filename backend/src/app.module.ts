import { Module, MiddlewareConsumer, NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerModule } from '@nestjs/throttler';
import { join } from 'path';
import { existsSync } from 'fs';
import { validateEnv } from './config/env.config';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { CoursesModule } from './courses/courses.module';
import { LessonsModule } from './lessons/lessons.module';
import { ProgressModule } from './progress/progress.module';
import { OrdersModule } from './orders/orders.module';
import { AdminModule } from './admin/admin.module';
import { CertificatesModule } from './certificates/certificates.module';
import { UnitsModule } from './units/units.module';
import { UsersModule } from './users/users.module';
import { NotificationsModule } from './notifications/notifications.module';
import { EmailModule } from './email/email.module';
import { CsrfMiddleware } from './common/middleware/csrf.middleware';
import { AppController } from './app.controller';

// Ruta donde el Dockerfile copiará el build del frontend
const FRONTEND_BUILD_PATH = join(__dirname, '..', 'public');
const frontendExists = existsSync(FRONTEND_BUILD_PATH);

const staticModule = frontendExists
  ? [
      ServeStaticModule.forRoot({
        rootPath: FRONTEND_BUILD_PATH,
        exclude: ['/api{/*splat}'],
      }),
    ]
  : [];

@Module({
  imports: [
    ...staticModule,
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 5,
      },
    ]),
    DatabaseModule,
    AuthModule,
    CoursesModule,
    LessonsModule,
    ProgressModule,
    OrdersModule,
    AdminModule,
    CertificatesModule,
    UnitsModule,
    UsersModule,
    NotificationsModule,
    EmailModule,
  ],
  controllers: [AppController],
  providers: [],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CsrfMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
