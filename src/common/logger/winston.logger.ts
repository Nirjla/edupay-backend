import { Injectable, LoggerService } from '@nestjs/common';
import { createLogger, format, transports, Logger } from 'winston';

@Injectable()
export class WinstonLogger implements LoggerService {
  private readonly logger: Logger;

  constructor() {
    const isDev = process.env.NODE_ENV !== 'production';
    const isTest = process.env.NODE_ENV === 'test';
    this.logger = createLogger({
      level: isTest ? 'silent' : (process.env.LOG_LEVEL || 'info'),
      silent: isTest,
      format: isDev
        ? format.combine(
            format.colorize(),
            format.timestamp({ format: 'HH:mm:ss' }),
            format.printf(({ timestamp, level, message, context, ...meta }) => {
              const ctx = context ? `[${context}]` : '';
              const rest = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
              return `${timestamp} ${level} ${ctx} ${message}${rest}`;
            }),
          )
        : format.combine(
            format.timestamp(),
            format.errors({ stack: true }),
            format.json(),
          ),
      transports: [new transports.Console()],
    });
  }

  log(message: string, context?: string): void {
    this.logger.info(message, { context, service: 'edupay-backend' });
  }

  error(message: string, trace?: string, context?: string): void {
    this.logger.error(message, { trace, context, service: 'edupay-backend' });
  }

  warn(message: string, context?: string): void {
    this.logger.warn(message, { context, service: 'edupay-backend' });
  }

  debug(message: string, context?: string): void {
    this.logger.debug(message, { context, service: 'edupay-backend' });
  }

  verbose(message: string, context?: string): void {
    this.logger.verbose(message, { context, service: 'edupay-backend' });
  }

  logWithMeta(level: string, message: string, meta: Record<string, unknown>): void {
    this.logger.log(level, message, meta);
  }
}
