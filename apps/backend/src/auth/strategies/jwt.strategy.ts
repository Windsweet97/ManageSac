import { Injectable, Inject, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { databaseRoles, JwtPayload, RoleCode } from 'shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(ConfigService) config: ConfigService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.getOrThrow('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload) {
    if (typeof payload.sub !== 'string' || !Object.values(RoleCode).includes(payload.role))
      throw new UnauthorizedException();
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub, deletedAt: null },
      include: { roles: { include: { role: true } } },
    });
    if (!user || user.status === 'INACTIVE' || user.tokenVersion !== payload.tokenVersion)
      throw new UnauthorizedException();
    const codes = user.roles.map((item) => item.role.code);
    if (
      !codes.includes(databaseRoles[payload.role]) ||
      (codes.includes('SECURITY_GUARD') && codes.length !== 1)
    )
      throw new UnauthorizedException();
    return {
      id: user.id,
      email: user.email,
      role: payload.role,
      mustChangePassword: user.mustChangePassword || user.status === 'PENDING_PASSWORD_CHANGE',
    };
  }
}
