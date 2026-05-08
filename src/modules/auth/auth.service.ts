import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { UserEntity, UserRole } from '../user/entities/user.entity';
import { RefreshTokenEntity } from '../user/entities/refresh-token.entity';
import { TenantService } from '../tenant/tenant.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

interface TokenContext {
  userAgent?: string;
  ipAddress?: string;
}

@Injectable()
export class AuthService {
  private readonly BCRYPT_ROUNDS = 12;
  private readonly REFRESH_TTL_SECONDS = parseInt(process.env.JWT_REFRESH_TTL || '2592000', 10);
  private readonly REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!;

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly tokenRepo: Repository<RefreshTokenEntity>,
    private readonly jwtService: JwtService,
    private readonly tenantService: TenantService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private signAccess(userId: string, email: string, role: UserRole, tenantId: string | null): string {
    return this.jwtService.sign(
      { sub: userId, email, role, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: parseInt(process.env.JWT_ACCESS_TTL || '900', 10) },
    );
  }

  private signRefresh(userId: string, jti: string): string {
    return this.jwtService.sign(
      { sub: userId, jti },
      { secret: this.REFRESH_SECRET, expiresIn: this.REFRESH_TTL_SECONDS },
    );
  }

  private async issueTokens(
    user: UserEntity,
    ctx: TokenContext,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const jti = crypto.randomUUID();
    const accessToken = this.signAccess(user.id, user.email, user.role, user.tenantId);
    const refreshToken = this.signRefresh(user.id, jti);
    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + this.REFRESH_TTL_SECONDS * 1000);
    const entity = this.tokenRepo.create({
      id: jti,
      userId: user.id,
      tenantId: user.tenantId,
      tokenHash,
      expiresAt,
      userAgent: ctx.userAgent ?? null,
      ipAddress: ctx.ipAddress ?? null,
    });
    await this.tokenRepo.save(entity);
    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto, ctx: TokenContext) {
    const tenant = await this.tenantService.getByCode(dto.tenantCode);
    if (!tenant.isActive) throw new UnauthorizedException('Tenant disabled');
    const exists = await this.userRepo.findOne({ where: { tenantId: tenant.id, email: dto.email } });
    if (exists) throw new ConflictException('Email already registered');
    const passwordHash = await bcrypt.hash(dto.password, this.BCRYPT_ROUNDS);
    const user = this.userRepo.create({
      tenantId: tenant.id,
      email: dto.email,
      passwordHash,
      fullName: dto.fullName,
      role: UserRole.STUDENT,
    });
    await this.userRepo.save(user);
    const tokens = await this.issueTokens(user, ctx);
    return {
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, tenantId: user.tenantId },
      ...tokens,
    };
  }

  async login(dto: LoginDto, ctx: TokenContext) {
    const tenant = await this.tenantService.getByCode(dto.tenantCode).catch(() => null);
    if (!tenant || !tenant.isActive) throw new UnauthorizedException('Invalid credentials');
    const user = await this.userRepo.findOne({ where: { tenantId: tenant.id, email: dto.email } });
    if (!user || !user.isActive) throw new UnauthorizedException('Invalid credentials');
    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');
    await this.userRepo.update(user.id, { lastLoginAt: new Date() });
    const tokens = await this.issueTokens(user, ctx);
    return {
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, tenantId: user.tenantId },
      ...tokens,
    };
  }

  async loginPlatform(dto: { email: string; password: string }, ctx: TokenContext) {
    const user = await this.userRepo.findOne({
      where: { tenantId: null as any, email: dto.email, role: UserRole.PLATFORM_ADMIN },
    });
    if (!user || !user.isActive) throw new UnauthorizedException('Invalid credentials');
    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');
    const tokens = await this.issueTokens(user, ctx);
    return {
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, tenantId: null },
      ...tokens,
    };
  }

  async refresh(rawToken: string, ctx: TokenContext) {
    let payload: { sub: string; jti: string };
    try {
      payload = this.jwtService.verify(rawToken, { secret: this.REFRESH_SECRET });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
    const stored = await this.tokenRepo.findOne({ where: { id: payload.jti } });
    if (!stored) throw new UnauthorizedException('Unknown refresh token');
    if (stored.revokedAt) throw new UnauthorizedException('Refresh token revoked');
    if (stored.expiresAt < new Date()) throw new UnauthorizedException('Refresh token expired');
    if (stored.tokenHash !== this.hashToken(rawToken)) throw new UnauthorizedException('Token mismatch');
    const user = await this.userRepo.findOne({ where: { id: stored.userId, isActive: true } });
    if (!user) throw new UnauthorizedException('User inactive');
    const newTokens = await this.issueTokens(user, ctx);
    const newPayload = this.jwtService.decode(newTokens.refreshToken) as { jti: string };
    await this.tokenRepo.update(stored.id, { revokedAt: new Date(), replacedById: newPayload.jti });
    return newTokens;
  }

  async logout(rawToken: string): Promise<void> {
    let payload: { jti: string };
    try {
      payload = this.jwtService.verify(rawToken, { secret: this.REFRESH_SECRET });
    } catch {
      return;
    }
    await this.tokenRepo.update({ id: payload.jti }, { revokedAt: new Date() });
  }
}
