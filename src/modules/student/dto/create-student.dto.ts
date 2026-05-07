import { IsEmail, IsString, IsInt, IsNumber, Min, Max, MinLength, MaxLength, IsOptional } from 'class-validator';

export class CreateStudentDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @IsString()
  @MinLength(1)
  @MaxLength(50)
  rollNumber: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  program: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  department: string;

  @IsInt()
  @Min(1)
  @Max(20)
  semester: number;

  @IsInt()
  @Min(2000)
  @Max(2100)
  yearOfAdmission: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  scholarshipPct?: number;
}
