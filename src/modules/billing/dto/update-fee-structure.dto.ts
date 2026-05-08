import {
  IsString,
  IsInt,
  Min,
  Max,
  IsArray,
  ValidateNested,
  IsNumber,
  IsOptional,
  IsBoolean,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FeeItemDto } from './create-fee-structure.dto';

export class UpdateFeeStructureDto {
  @IsOptional()
  @IsString()
  program?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  semester?: number;

  @IsOptional()
  @IsString()
  academicYear?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => FeeItemDto)
  items?: FeeItemDto[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
