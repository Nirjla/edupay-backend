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

export class FeeItemDto {
  @IsString()
  name: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount: number;
}

export class CreateFeeStructureDto {
  @IsString()
  program: string;

  @IsInt()
  @Min(1)
  @Max(12)
  semester: number;

  @IsString()
  academicYear: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => FeeItemDto)
  items: FeeItemDto[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
