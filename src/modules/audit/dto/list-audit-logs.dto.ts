import { IsOptional, IsString } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListAuditLogsDto extends PaginationDto {
  @IsOptional()
  @IsString()
  resource?: string;
}
