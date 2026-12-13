import type { PaymentPayload } from '../../api/orders';

export interface PaymentOption {
  id: string;
  name: string;
  hint?: string;
  /** Short mark drawn in the tile; no third-party logos are bundled. */
  mark: string;
  tileClass: string;
  /** Simulated backend method this option is sent as. */
  method: PaymentPayload['payment_method'];
}

/**
 * Payment choices shown at checkout. The backend only simulates payments, so every option maps
 * to one of its mock methods; no real gateway is contacted.
 */
export const PAYMENT_OPTIONS: PaymentOption[] = [
  { id: 'momo', name: 'Ví MoMo', mark: 'Mo', tileClass: 'bg-[#a50064] text-white', method: 'mock_wallet' },
  { id: 'vnpay', name: 'VNPAY', hint: 'QR / Thẻ ATM', mark: 'VN', tileClass: 'bg-white text-[#005baa]', method: 'mock_card' },
  {
    id: 'card',
    name: 'Thẻ quốc tế',
    hint: 'Visa, Mastercard, JCB',
    mark: '',
    tileClass: 'bg-slate-800 text-white',
    method: 'mock_card',
  },
  { id: 'shopeepay', name: 'Ví ShopeePay', mark: 'S', tileClass: 'bg-[#ee4d2d] text-white', method: 'mock_wallet' },
  { id: 'zalopay', name: 'ZaloPay', mark: 'Zalo', tileClass: 'bg-[#0068ff] text-white', method: 'mock_wallet' },
];

/** Food category tabs, in display order, keyed by the category names the backend uses. */
export const FOOD_CATEGORY_TABS: { id: string; label: string }[] = [
  { id: 'Combo', label: 'Combo ưu đãi' },
  { id: 'Bắp', label: 'Bắp rang' },
  { id: 'Nước', label: 'Nước uống' },
];
