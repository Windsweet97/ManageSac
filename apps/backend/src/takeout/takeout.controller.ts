import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { RoleCode } from 'shared';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import {
  ConfirmTakeoutPickupDto,
  CreateTakeoutPermissionDto,
  TakeoutMealQueryDto,
  TakeoutPermissionQueryDto,
  TakeoutRosterQueryDto,
} from './dto/takeout.dto';
import { TakeoutWrite, TakeoutWriteGuard } from './takeout-write.guard';
import { TAKEOUT_READ_ROLES } from './takeout.access';
import { TakeoutService } from './takeout.service';

// 新模块照此编写：控制器声明角色与 DTO，写入前由守卫预检对象范围。
@Controller('takeout')
@UseGuards(TakeoutWriteGuard)
export class TakeoutController {
  constructor(@Inject(TakeoutService) private readonly service: TakeoutService) {}

  @Get('academic-years')
  @Roles(...TAKEOUT_READ_ROLES)
  academicYears() {
    return this.service.academicYears();
  }

  @Get('roster')
  @Roles(...TAKEOUT_READ_ROLES)
  roster(@Query() query: TakeoutRosterQueryDto, @Request() req: AuthenticatedRequest) {
    return this.service.roster(query, req.user.id, req.user.role);
  }

  @Get('overview')
  @Roles(...TAKEOUT_READ_ROLES)
  overview(@Request() req: AuthenticatedRequest) {
    return this.service.overview(req.user.id, req.user.role);
  }

  @Get('students')
  @Roles(...TAKEOUT_READ_ROLES)
  students(@Request() req: AuthenticatedRequest) {
    return this.service.students(req.user.id, req.user.role);
  }

  @Get('permissions')
  @Roles(...TAKEOUT_READ_ROLES)
  permissions(@Query() query: TakeoutPermissionQueryDto, @Request() req: AuthenticatedRequest) {
    return this.service.permissions(query, req.user.id, req.user.role);
  }

  @Post('permissions')
  @Roles(...TAKEOUT_READ_ROLES)
  @TakeoutWrite('createPermissions')
  createPermissions(
    @Body() dto: CreateTakeoutPermissionDto,
    @Request() req: AuthenticatedRequest,
    @Headers('idempotency-key') key: string,
  ) {
    return this.service.createPermissions(dto, req.user.id, req.user.role, key, req.requestId);
  }

  @Post('permissions/:id/revoke')
  @HttpCode(200)
  @Roles(...TAKEOUT_READ_ROLES)
  @TakeoutWrite('revokePermission')
  revokePermission(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
    @Headers('idempotency-key') key: string,
  ) {
    return this.service.revokePermission(id, req.user.id, req.user.role, key, req.requestId);
  }

  @Get('today')
  @Roles(...TAKEOUT_READ_ROLES, RoleCode.SecurityGuard)
  today(@Query() query: TakeoutMealQueryDto, @Request() req: AuthenticatedRequest) {
    return this.service.today(query.meal, req.user.id, req.user.role);
  }

  @Post('pickups')
  @Roles(RoleCode.SecurityGuard)
  @TakeoutWrite('confirmPickup')
  confirmPickup(
    @Body() dto: ConfirmTakeoutPickupDto,
    @Request() req: AuthenticatedRequest,
    @Headers('idempotency-key') key: string,
    @Headers('x-school-date') expectedDate?: string,
  ) {
    return this.service.confirmPickup(
      dto,
      req.user.id,
      req.user.role,
      key,
      req.requestId,
      expectedDate,
    );
  }

  @Post('pickups/:id/void')
  @HttpCode(200)
  @Roles(RoleCode.SecurityGuard)
  @TakeoutWrite('voidPickup')
  voidPickup(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
    @Headers('idempotency-key') key: string,
  ) {
    return this.service.voidPickup(id, req.user.id, req.user.role, key, req.requestId);
  }
}
