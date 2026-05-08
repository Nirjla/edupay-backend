import { IsString, IsOptional, IsBoolean, IsEmail, Length, IsObject } from 'class-validator';

export class UpdateTenantDto {
  @IsOptional() @IsString() @Length(2, 200) name?: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsOptional() @IsObject() settings?: Record<string, unknown>;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
