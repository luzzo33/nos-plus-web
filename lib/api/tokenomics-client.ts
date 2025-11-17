import { BaseApiClient } from './base-client';
import { buildNosApiUrl } from './monitorConfig';
import { TokenomicsHistoryResponse } from './types';

export class TokenomicsApiClient extends BaseApiClient {
  constructor() {
    super(buildNosApiUrl('/v3/tokenomics'), 'Tokenomics');
  }

  async getHistory(limit?: number): Promise<TokenomicsHistoryResponse> {
    const params = typeof limit === 'number' ? { limit } : undefined;
    const response = await this.axiosInstance.get('/nnp-0001', { params });
    return response.data;
  }
}
