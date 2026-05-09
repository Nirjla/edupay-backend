import { IsString, Length } from 'class-validator';

export class VerifyPaymentDto {
  @IsString()
  @Length(1, 100)
  pidx: string;
}
