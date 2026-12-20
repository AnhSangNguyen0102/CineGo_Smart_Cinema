// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotFoundPage from './NotFoundPage';

vi.mock('../components/layout/Navbar', () => ({ default: () => <div>Navbar</div> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));

describe('NotFoundPage', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders 404 message and a home link pointing to /', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );

    expect(screen.getByText('404')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Không tìm thấy trang' })).not.toBeNull();

    const homeLink = screen.getByRole('link', { name: /Về trang chủ/i });
    expect(homeLink.getAttribute('href')).toBe('/');
  });
});
