import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from './client';
import { getMovieById, getMovies, MOVIE_NOT_FOUND } from './catalog';

describe('catalog API error handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv('VITE_USE_MOCK', 'false');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('propagates API errors from getMovies instead of falling back to mock data', async () => {
    const apiError = Object.assign(new Error('Service unavailable'), { status: 500 });
    const getSpy = vi.spyOn(apiClient, 'get').mockRejectedValue(apiError);

    await expect(getMovies({ status: 'now_showing', pageSize: 25 })).rejects.toThrow(
      'Service unavailable'
    );
    expect(getSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects non-UUID movie IDs with MOVIE_NOT_FOUND without calling the backend', async () => {
    const getSpy = vi.spyOn(apiClient, 'get');

    await expect(getMovieById('not-a-uuid')).rejects.toMatchObject({
      message: MOVIE_NOT_FOUND,
      status: 404,
    });
    expect(getSpy).not.toHaveBeenCalled();
  });

  it.each([404, 422])(
    'normalizes %i responses from getMovieById into MOVIE_NOT_FOUND',
    async (status) => {
      const apiError = Object.assign(new Error('Request failed'), { status });
      vi.spyOn(apiClient, 'get').mockRejectedValue(apiError);

      await expect(
        getMovieById('00000000-0000-0000-0000-000000000000')
      ).rejects.toMatchObject({
        message: MOVIE_NOT_FOUND,
        status: 404,
      });
    }
  );

  it('rethrows server errors from getMovieById without falling back to mock data', async () => {
    const apiError = Object.assign(new Error('Internal Server Error'), { status: 500 });
    vi.spyOn(apiClient, 'get').mockRejectedValue(apiError);

    await expect(
      getMovieById('00000000-0000-0000-0000-000000000000')
    ).rejects.toThrow('Internal Server Error');
  });
});
