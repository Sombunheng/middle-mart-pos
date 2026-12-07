import api from './api'
import type { PaymentPage, PaymentSearch } from '../types/payment'

export const paymentService = {
  list: async (params: PaymentSearch): Promise<PaymentPage> => {
    const response = await api.get<PaymentPage>('/payments/list', {
      params: {
        ...params,
        q: params.q || undefined,
        include_voided: params.include_voided || undefined,
        date_from: params.date_from || undefined,
        date_to: params.date_to || undefined,
      },
    })
    return response.data
  },
}
