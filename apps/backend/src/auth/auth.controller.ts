import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import { JwtService } from '@nestjs/jwt';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { databaseRoles, demoUsers, JwtPayload, type LoginResult, RoleCode } from 'shared';
import { authFields, canAssumeRole, roleCodes } from './identity';
import { CURRENT_HOMEROOM } from '../common/utils/homeroom-scope';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

export class DevLoginDto {
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional()
  @Transform(
    ({ value }) => Object.values(RoleCode).find((role) => databaseRoles[role] === value) ?? value,
  )
  @IsEnum(RoleCode)
  role?: RoleCode;
}

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  @Public()
  @Post('dev-login')
  @HttpCode(200)
  async login(@Body() dto: DevLoginDto): Promise<LoginResult> {
    if (process.env.NODE_ENV === 'production') throw new NotFoundException();
    if (Boolean(dto.role) === Boolean(dto.userId))
      throw new BadRequestException('请选择一个角色或用户');
    const identity = demoUsers.find((item) =>
      dto.userId ? item.id === dto.userId : item.role === dto.role,
    );
    if (!identity) throw new NotFoundException('未找到示例账号');
    const user = await this.prisma.user.findFirst({
      where: {
        id: identity.id,
        deletedAt: null,
        status: 'ACTIVE',
        mustChangePassword: false,
      },
      select: { ...authFields, fullName: true },
    });
    if (!user) throw new NotFoundException('示例身份不可用');
    const codes = roleCodes(user);
    if (!canAssumeRole(codes, identity.role)) throw new NotFoundException('示例身份不可用');
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: identity.role,
      tokenVersion: user.tokenVersion,
      mustChangePassword: user.mustChangePassword,
    };
    const isHomeroomTeacher =
      codes.has('TEACHER') &&
      (await this.prisma.homeroomTeacherAssignment.count({
        where: {
          teacherId: user.id,
          activeKey: { not: null },
          homeroomClass: { is: CURRENT_HOMEROOM },
        },
      })) > 0;
    return {
      accessToken: await this.jwt.signAsync(payload),
      expiresIn: 3600,
      user: { ...identity, fullName: user.fullName, email: user.email, isHomeroomTeacher },
    };
  }
}
