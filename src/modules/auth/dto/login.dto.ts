import { IsEmail, IsString, Matches } from 'class-validator';

export class LoginDto {
  @IsString()
  @Matches(/^[A-Z0-9]+$/, { message: 'tenantCode must be uppercase alphanumeric' })
  tenantCode: string;

  @IsEmail()
  email: string;

  @IsString()
  password: string;
}
