import { IsUUID, IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateInvoiceDto {
  @IsUUID()
  studentId: string;

  @IsUUID()
  feeStructureId: string;

  @IsDateString()
  dueDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
