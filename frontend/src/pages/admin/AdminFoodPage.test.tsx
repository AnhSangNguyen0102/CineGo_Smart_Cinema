// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import AdminFoodPage from './AdminFoodPage';
import * as adminApi from '../../api/admin';
import { extractApiErrorMessage } from '../../api/client';

vi.mock('../../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../../components/effects/AmbientEffects', () => ({ default: () => null }));

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AdminFoodPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('extractApiErrorMessage', () => {
  it('formats FastAPI 422 validation detail array safely into a string', () => {
    const err = {
      response: {
        data: {
          detail: [
            {
              type: 'greater_than_equal',
              loc: ['body', 'price'],
              msg: 'Input should be greater than or equal to 0',
            },
          ],
        },
      },
    };
    expect(extractApiErrorMessage(err, 'Fallback')).toBe(
      'price: Input should be greater than or equal to 0'
    );
  });

  it('returns plain string detail directly', () => {
    const err = { response: { data: { detail: 'Voucher code already exists' } } };
    expect(extractApiErrorMessage(err, 'Fallback')).toBe('Voucher code already exists');
  });
});

describe('AdminFoodPage regressions (BUG-UC11.4-01 & BUG-UC11.4-02)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(adminApi, 'listAdminFood').mockResolvedValue([
      {
        id: 'food-1',
        name: 'Combo Bắp Nước',
        category: 'Combo',
        price: 89000,
        stock: 20,
        image_url: null,
        status: 'active',
      },
    ]);
    vi.spyOn(adminApi, 'listAdminVouchers').mockResolvedValue([
      {
        id: 'voucher-1',
        code: 'PA5TEST20K',
        voucher_type: 'fixed',
        value: 20000,
        min_order: 50000,
        max_discount: 0,
        starts_at: null,
        ends_at: '2026-12-31T16:59:00.000Z',
        usage_limit: 50,
        usage_count: 0,
        status: 'active',
      },
    ]);
  });

  afterEach(() => {
    cleanup();
  });

  it('renders a readable error instead of crashing when createAdminFood fails with FastAPI 422 array detail', async () => {
    vi.spyOn(adminApi, 'createAdminFood').mockRejectedValue({
      response: {
        status: 422,
        data: {
          detail: [
            {
              type: 'greater_than_equal',
              loc: ['body', 'price'],
              msg: 'Input should be greater than or equal to 0',
            },
          ],
        },
      },
    });

    renderPage();
    await screen.findByText('Combo Bắp Nước');

    fireEvent.click(screen.getByRole('button', { name: /Thêm món/i }));
    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[0], { target: { value: 'Snack 422' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(
      await screen.findByText('price: Input should be greater than or equal to 0')
    ).not.toBeNull();
  });

  it('blocks negative food price on client with clear Vietnamese message without calling API', async () => {
    const createSpy = vi.spyOn(adminApi, 'createAdminFood');
    renderPage();
    await screen.findByText('Combo Bắp Nước');

    fireEvent.click(screen.getByRole('button', { name: /Thêm món/i }));
    const textInputs = screen.getAllByRole('textbox');
    const numberInputs = screen.getAllByRole('spinbutton');
    fireEvent.change(textInputs[0], { target: { value: 'Test Gia Am' } });
    fireEvent.change(numberInputs[0], { target: { value: '-10000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Giá bán phải là số lớn hơn hoặc bằng 0.')).not.toBeNull();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('blocks percent voucher > 100% cleanly without crashing', async () => {
    const createSpy = vi.spyOn(adminApi, 'createAdminVoucher');
    renderPage();
    await screen.findByText('Combo Bắp Nước');

    fireEvent.click(screen.getByRole('button', { name: /Thêm voucher/i }));
    fireEvent.change(screen.getByPlaceholderText('CINEGO50K'), { target: { value: 'PA5BADPCT' } });
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'percent' } });
    const numberInputs = screen.getAllByRole('spinbutton');
    fireEvent.change(numberInputs[0], { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(
      await screen.findByText('Giá trị giảm theo phần trăm không được vượt quá 100%.')
    ).not.toBeNull();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('prefills and preserves existing voucher expiry (ends_at) when editing only discount value', async () => {
    const updateSpy = vi.spyOn(adminApi, 'updateAdminVoucher').mockResolvedValue({
      id: 'voucher-1',
      code: 'PA5TEST20K',
      voucher_type: 'fixed',
      value: 25000,
      min_order: 50000,
      max_discount: 0,
      starts_at: null,
      ends_at: '2026-12-31T16:59:00.000Z',
      usage_limit: 50,
      usage_count: 0,
      status: 'active',
    });

    renderPage();
    await screen.findByText('Combo Bắp Nước');

    fireEvent.click(screen.getByRole('button', { name: /Voucher \(1\)/i }));
    await screen.findByText('PA5TEST20K');

    fireEvent.click(screen.getByRole('button', { name: /Sửa/i }));
    const dateInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    expect(dateInput).not.toBeNull();
    expect(dateInput.value).toMatch(/^2026-12-31T\d{2}:\d{2}$/);

    const numberInputs = screen.getAllByRole('spinbutton');
    fireEvent.change(numberInputs[0], { target: { value: '25000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    const [, payload] = updateSpy.mock.calls[0];
    expect(payload.value).toBe(25000);
    expect(payload.ends_at).toBe('2026-12-31T16:59:00.000Z');
  });
});
