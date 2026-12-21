import { Module } from '@nestjs/common';
import { TakeoutWriteGuard } from './takeout-write.guard';
import { TakeoutController } from './takeout.controller';
import { TakeoutService } from './takeout.service';

@Module({ controllers: [TakeoutController], providers: [TakeoutService, TakeoutWriteGuard] })
export class TakeoutModule {}
