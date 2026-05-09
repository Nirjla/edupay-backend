import { Injectable, BadGatewayException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

export interface KhaltiInitiateParams {
  secretKey: string;
  testMode: boolean;
  invoiceId: string;
  invoiceNumber: string;
  netAmountNPR: number;
  returnUrl: string;
}

export interface KhaltiInitiateResult {
  pidx: string;
  paymentUrl: string;
  expiresAt: string;
  rawResponse: Record<string, unknown>;
}

export interface KhaltiLookupParams {
  secretKey: string;
  testMode: boolean;
  pidx: string;
}

export interface KhaltiLookupResult {
  status: string;
  transactionId: string | null;
  totalAmountPaisa: number;
  rawResponse: Record<string, unknown>;
}

@Injectable()
export class KhaltiService {
  constructor(private readonly httpService: HttpService) {}

  private baseUrl(testMode: boolean): string {
    return testMode ? 'https://a.khalti.com' : 'https://khalti.com';
  }

  async initiate(params: KhaltiInitiateParams): Promise<KhaltiInitiateResult> {
    const url = `${this.baseUrl(params.testMode)}/api/v2/epayment/initiate/`;
    const amountPaisa = Math.round(params.netAmountNPR * 100);
    try {
      const res = await firstValueFrom(
        this.httpService.post(
          url,
          {
            return_url: params.returnUrl,
            website_url: params.returnUrl,
            amount: amountPaisa,
            purchase_order_id: params.invoiceId,
            purchase_order_name: params.invoiceNumber,
          },
          {
            headers: {
              Authorization: `key ${params.secretKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          },
        ),
      );
      const data = res.data as Record<string, unknown>;
      return {
        pidx: data.pidx as string,
        paymentUrl: data.payment_url as string,
        expiresAt: data.expires_at as string,
        rawResponse: data,
      };
    } catch {
      throw new BadGatewayException({ message: 'Khalti gateway error', code: 'GATEWAY_ERROR' });
    }
  }

  async lookup(params: KhaltiLookupParams): Promise<KhaltiLookupResult> {
    const url = `${this.baseUrl(params.testMode)}/api/v2/epayment/lookup/`;
    try {
      const res = await firstValueFrom(
        this.httpService.post(
          url,
          { pidx: params.pidx },
          {
            headers: {
              Authorization: `key ${params.secretKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          },
        ),
      );
      const data = res.data as Record<string, unknown>;
      return {
        status: data.status as string,
        transactionId: (data.transaction_id as string | null) ?? null,
        totalAmountPaisa: data.total_amount as number,
        rawResponse: data,
      };
    } catch {
      throw new BadGatewayException({ message: 'Khalti gateway error', code: 'GATEWAY_ERROR' });
    }
  }
}
