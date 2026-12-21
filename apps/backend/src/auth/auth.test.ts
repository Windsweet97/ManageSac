import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { databaseRoles, demoId, JwtPayload, RoleCode } from 'shared';
import { AuthController, DevLoginDto } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';

const user = {
  id: demoId(4),
  email: 'demo-04@example.invalid',
  fullName: '示例教师 A',
  status: 'ACTIVE',
  tokenVersion: 2,
  mustChangePassword: false,
  roles: [{ role: { code: 'TEACHER' } }],
};
const jwt = new JwtService({ secret: 'test-only-signature', signOptions: { expiresIn: 3600 } });
const payload: JwtPayload = {
  sub: user.id,
  email: user.email,
  role: RoleCode.Teacher,
  tokenVersion: 2,
  mustChangePassword: false,
};
function fixture(row: typeof user | null = user) {
  const db = {
    user: { findFirst: vi.fn().mockResolvedValue(row), findUnique: vi.fn().mockResolvedValue(row) },
    homeroomTeacherAssignment: { count: vi.fn().mockResolvedValue(1) },
  } as unknown as PrismaService;
  return {
    auth: new AuthController(db, jwt),
    strategy: new JwtStrategy(new ConfigService({ JWT_SECRET: 'test-only-signature' }), db),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});
describe('模拟登录与访问令牌', () => {
  it.each(Object.values(RoleCode))('%s 的数据库角色码可作为登录参数', (role) => {
    expect(plainToInstance(DevLoginDto, { role: databaseRoles[role] }).role).toBe(role);
  });
  it.each([{ role: RoleCode.Teacher }, { userId: user.id }])(
    '按单个选择器签发主项目结构的令牌',
    async (selector) => {
      const { auth, strategy } = fixture();
      const result = await auth.login(selector);
      const verified = jwt.verify<JwtPayload>(result.accessToken);
      expect(verified).toEqual({ ...payload, iat: expect.any(Number), exp: expect.any(Number) });
      expect(verified.exp! - verified.iat!).toBe(3600);
      expect(await strategy.validate(verified)).toMatchObject({
        id: user.id,
        role: RoleCode.Teacher,
      });
    },
  );
  it('拒绝未知编号、缺少选择器及重复选择', async () => {
    const { auth } = fixture();
    await expect(auth.login({ userId: demoId(999) })).rejects.toThrow('示例账号');
    await expect(auth.login({})).rejects.toThrow('请选择');
    await expect(auth.login({ userId: user.id, role: RoleCode.Teacher })).rejects.toThrow('请选择');
  });
  it('已撤销的示例角色和混合门岗身份不能通过登录', async () => {
    for (const roles of [
      [],
      [{ role: { code: 'STUDENT' } }],
      [...user.roles, { role: { code: 'SECURITY_GUARD' } }],
    ]) {
      await expect(
        fixture({ ...user, roles }).auth.login({ userId: user.id }),
      ).rejects.toMatchObject({ status: 404 });
    }
  });
  it('纯管理角色无需查询班主任关系', async () => {
    const { auth } = fixture({ ...user, roles: [{ role: { code: 'ADMIN' } }] });
    const result = await auth.login({ role: RoleCode.Admin });
    expect(result.user.isHomeroomTeacher).toBe(false);
  });
  it('生产环境关闭开发登录', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(fixture().auth.login({ role: RoleCode.Teacher })).rejects.toMatchObject({
      status: 404,
    });
  });
  it('令牌版本、停用、角色撤销及门岗混合授权均使访问失败', async () => {
    for (const row of [
      null,
      { ...user, tokenVersion: 3 },
      { ...user, status: 'INACTIVE' },
      { ...user, roles: [] },
      { ...user, roles: [...user.roles, { role: { code: 'SECURITY_GUARD' } }] },
    ]) {
      await expect(fixture(row).strategy.validate(payload)).rejects.toMatchObject({ status: 401 });
    }
  });
});
