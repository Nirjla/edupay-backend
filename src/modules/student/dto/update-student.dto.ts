import { IsOptional, IsString, IsInt, IsNumber, Min, Max, IsEnum } from 'class-validator';
import { StudentStatus } from '../entities/student.entity';

export class UpdateStudentDto {
  @IsOptional()
  @IsString()
  program?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  semester?: number;

  @IsOptional()
  @IsEnum(StudentStatus)
  status?: StudentStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  scholarshipPct?: number;
}
