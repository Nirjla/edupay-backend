import { IsUUID, IsDateString, IsString, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class BulkCreateInvoiceDto {
  @IsUUID()
  feeStructureId: string;

  @IsString()
  program: string;

  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(12)
  semester: number;

  @IsDateString()
  dueDate: string;
}
