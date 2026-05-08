import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { PlatformLoginDto } from './dto/platform-login.dto';

function ctxOf(req: Request) {
  return { userAgent: req.headers['user-agent'], ipAddress: req.ip };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    const data = await this.authService.register(dto, ctxOf(req));
    return { data };
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const data = await this.authService.login(dto, ctxOf(req));
    return { data };
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    const data = await this.authService.refresh(dto.refreshToken, ctxOf(req));
    return { data };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Body() dto: RefreshDto, @Res() res: Response) {
    await this.authService.logout(dto.refreshToken);
    res.status(204).send();
  }

  @Post('platform-login')
  @HttpCode(200)
  async platformLogin(@Body() dto: PlatformLoginDto, @Req() req: Request) {
    const data = await this.authService.loginPlatform(dto, ctxOf(req));
    return { data };
  }
}
