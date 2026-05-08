import { IsEmail, IsString, Length, Matches } from 'class-validator';

export class RegisterDto {
  @IsString()
  @Matches(/^[A-Z0-9]+$/, { message: 'tenantCode must be uppercase alphanumeric' })
  tenantCode: string;

  @IsEmail()
  email: string;

  @IsString()
  @Length(8, 100)
  password: string;

  @IsString()
  @Length(1, 120)
  fullName: string;
}
