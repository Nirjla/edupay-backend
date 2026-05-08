import { createParamDecorator, ExecutionContext, ForbiddenException } from '@nestjs/common';

export const TenantId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const user = ctx.switchToHttp().getRequest().user;
    if (!user?.tenantId) throw new ForbiddenException('Tenant scope required');
    return user.tenantId;
  },
);
