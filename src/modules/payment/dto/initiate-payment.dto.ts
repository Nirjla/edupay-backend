import { IsUUID, IsUrl } from 'class-validator';

export class InitiatePaymentDto {
  @IsUUID()
  invoiceId: string;

  @IsUrl()
  returnUrl: string;
}
