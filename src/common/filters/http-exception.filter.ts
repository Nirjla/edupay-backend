import {
  ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exResponse = exception.getResponse();
      const body = typeof exResponse === 'object' ? (exResponse as Record<string, unknown>) : {};
      const message =
        typeof exResponse === 'string'
          ? exResponse
          : (body.message as string) ?? 'Error';
      const details =
        Array.isArray(body.message) ? (body.message as unknown[]) : undefined;
      const code =
        (body.code as string | undefined) ?? HttpStatus[status] ?? 'ERROR';
      response.status(status).json({
        error: {
          code,
          message: Array.isArray(message) ? 'Validation failed' : message,
          details,
          path: request.url,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    response.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
        path: request.url,
        timestamp: new Date().toISOString(),
      },
    });
  }
}
