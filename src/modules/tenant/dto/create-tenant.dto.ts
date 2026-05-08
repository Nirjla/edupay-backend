import { IsString, IsOptional, IsBoolean, IsEmail, Length, Matches, IsObject } from 'class-validator';

export class CreateTenantDto {
  @IsString()
  @Length(1, 200)
  name: string;

  @IsString()
  @Length(2, 20)
  @Matches(/^[A-Z0-9]+$/, { message: 'code must be uppercase alphanumeric' })
  code: string;

  @IsString()
  @Length(1, 100)
  @Matches(/^[a-z0-9-]+$/, { message: 'subdomain must be lowercase alphanumeric/dashes' })
  subdomain: string;

  @IsEmail()
  contactEmail: string;

  @IsOptional()
  @IsObject()
  settings?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
