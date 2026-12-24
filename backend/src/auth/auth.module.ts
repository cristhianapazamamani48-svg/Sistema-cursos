import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { SessionGuard } from './guards/session.guard';
import { RolesGuard } from './guards/roles.guard';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, RolesGuard, AuthThrottlerGuard],
  exports: [AuthService, SessionGuard, RolesGuard],
})
export class AuthModule {}
