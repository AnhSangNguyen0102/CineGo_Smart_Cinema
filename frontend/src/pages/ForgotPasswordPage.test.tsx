// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForgotPasswordPage from './ForgotPasswordPage';
import * as authApi from '../api/auth';

vi.mock('../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('validates invalid email and submits reset request showing demo token banner', async () => {
    const spy = vi.spyOn(authApi, 'requestPasswordReset').mockResolvedValue({
      message: 'Reset instructions sent.',
      demo_token: 'demo-reset-token-123456',
    });

    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>
    );

    const submitBtn = screen.getByRole('button', { name: /Send Reset Link/i });
    fireEvent.click(submitBtn);
    expect(screen.getByText('Email address is required.')).not.toBeNull();
    expect(spy).not.toHaveBeenCalled();

    const input = screen.getByLabelText('Email Address');
    fireEvent.change(input, { target: { value: 'member@cinego.vn' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith('member@cinego.vn');
    });

    expect(await screen.findByText('Reset instructions sent.')).not.toBeNull();
    expect(screen.getByText('demo-reset-token-123456')).not.toBeNull();
    const continueLink = screen.getByRole('link', { name: /Continue to Reset Password/i });
    expect(continueLink.getAttribute('href')).toContain('demo-reset-token-123456');
  });
});
