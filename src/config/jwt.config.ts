import { registerAs } from '@nestjs/config';

export default registerAs('jwt', () => ({
  accessSecret: process.env.JWT_ACCESS_SECRET,
  refreshSecret: process.env.JWT_REFRESH_SECRET,
  accessTtl: parseInt(process.env.JWT_ACCESS_TTL || '900', 10),
  refreshTtl: parseInt(process.env.JWT_REFRESH_TTL || '2592000', 10),
}));
