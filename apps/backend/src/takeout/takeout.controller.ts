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
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { RoleCode } from 'shared';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import {
  ConfirmTakeoutPickupDto,
  CreateTakeoutPermissionDto,
  TakeoutMealQueryDto,
  TakeoutPermissionQueryDto,
} from './dto/takeout.dto';
import { TakeoutWriteGuard } from './takeout-write.guard';
import { TAKEOUT_READ_ROLES, TakeoutService } from './takeout.service';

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
  createPermissions(
    @Body() dto: CreateTakeoutPermissionDto,
    @Request() req: AuthenticatedRequest,
    @Headers('idempotency-key') key: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.service.createPermissions(
      dto,
      req.user.id,
      req.user.role,
      key,
      this.requestId(req, response),
    );
  }

  @Post('permissions/:id/revoke')
  @HttpCode(200)
  @Roles(...TAKEOUT_READ_ROLES)
  revokePermission(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
    @Headers('idempotency-key') key: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.service.revokePermission(
      id,
      req.user.id,
      req.user.role,
      key,
      this.requestId(req, response),
    );
  }

  @Get('today')
  @Roles(...TAKEOUT_READ_ROLES, RoleCode.SecurityGuard)
  today(@Query() query: TakeoutMealQueryDto, @Request() req: AuthenticatedRequest) {
    return this.service.today(query.meal, req.user.id, req.user.role);
  }

  @Post('pickups')
  @Roles(RoleCode.SecurityGuard)
  confirmPickup(
    @Body() dto: ConfirmTakeoutPickupDto,
    @Request() req: AuthenticatedRequest,
    @Headers('idempotency-key') key: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.service.confirmPickup(
      dto,
      req.user.id,
      req.user.role,
      key,
      this.requestId(req, response),
    );
  }

  @Post('pickups/:id/void')
  @HttpCode(200)
  @Roles(RoleCode.SecurityGuard)
  voidPickup(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
    @Headers('idempotency-key') key: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.service.voidPickup(
      id,
      req.user.id,
      req.user.role,
      key,
      this.requestId(req, response),
    );
  }

  private requestId(req: AuthenticatedRequest, response: Response) {
    const supplied = req.headers['x-request-id'];
    const id =
      typeof supplied === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(supplied)
        ? supplied
        : randomUUID();
    response.setHeader('X-Request-Id', id);
    return id;
  }
}
