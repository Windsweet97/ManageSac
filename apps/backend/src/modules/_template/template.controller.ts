import { Controller, Get, Inject, Query, Request } from '@nestjs/common';
import { RoleCode } from 'shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedRequest } from '../../common/types/authenticated-request.type';
import { TemplateQueryDto } from './dto/template-query.dto';
import { TemplateService } from './template.service';

@Controller('template')
@Roles(RoleCode.Teacher, RoleCode.Parent, RoleCode.Student)
export class TemplateController {
  constructor(@Inject(TemplateService) private readonly service: TemplateService) {}
  @Get('students')
  list(@Request() request: AuthenticatedRequest, @Query() query: TemplateQueryDto) {
    return this.service.students(request.user.id, request.user.role, query.limit);
  }
}
