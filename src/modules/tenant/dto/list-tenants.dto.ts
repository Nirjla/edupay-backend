import { IsOptional, IsString, IsBooleanString } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListTenantsDto extends PaginationDto {
  @IsOptional() @IsString() code?: string;
  @IsOptional() @IsBooleanString() isActive?: string;
}
