import { AttendanceController } from './attendance/attendance.controller';
import { CalendarController } from './campus/calendar.controller';
import { CampusController } from './campus/campus.controller';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth/auth.controller';
import { JwtStrategy } from './auth/strategies/jwt.strategy';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PrismaModule } from './prisma/prisma.module';
import { TakeoutModule } from './takeout/takeout.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
    PassportModule,
    PrismaModule,
    TakeoutModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.getOrThrow<string>('JWT_SECRET');
        if (process.env.NODE_ENV === 'production' && secret === 'dev-only-change-me')
          throw new Error('请设置独立的签名密钥');
        return { secret, signOptions: { expiresIn: 3600 } };
      },
    }),
  ],
  controllers: [
    AttendanceController,
    CalendarController,
    CampusController,
    ...(process.env.NODE_ENV === 'production' ? [] : [AuthController]),
  ],
  providers: [
    JwtStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
