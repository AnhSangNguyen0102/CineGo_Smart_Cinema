// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import apiClient from '../api/client';
import LoginPage from './LoginPage';

vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));
vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/layout/Footer', () => ({ default: () => null }));

describe('LoginPage', () => {
  const api = new MockAdapter(apiClient);
  afterEach(() => {
    cleanup();
    api.reset();
  });

  it.each([
    [401, 'Account locked by administrator', 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên để được hỗ trợ.'],
    [401, 'Invalid email or password', 'Email hoặc mật khẩu không đúng.'],
    [429, 'Too many failed attempts; try again later', 'Vui lòng thử lại sau 15 phút.'],
  ] as const)('explains %s %s', async (status, detail, message) => {
    api.onPost('/auth/login').reply(status, { detail });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect((await screen.findByRole('alert')).textContent).toContain(message);
  });
});
