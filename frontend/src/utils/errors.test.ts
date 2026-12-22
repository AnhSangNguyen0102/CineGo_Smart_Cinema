import { describe, expect, it } from 'vitest';
import { extractApiErrorMessage } from './errors';

describe('extractApiErrorMessage', () => {
  it('returns string detail directly', () => {
    const err = { response: { data: { detail: 'Movie not found' } } };
    expect(extractApiErrorMessage(err, 'Fallback')).toBe('Movie not found');
  });

  it('formats Pydantic 422 validation array detail safely into a string', () => {
    const err = {
      response: {
        data: {
          detail: [
            { loc: ['body', 'duration_minutes'], msg: 'Input should be a valid integer' },
            { loc: ['body', 'base_price'], msg: 'Input should be greater than or equal to 0' },
          ],
        },
      },
    };
    expect(extractApiErrorMessage(err, 'Fallback')).toBe(
      'duration_minutes: Input should be a valid integer, base_price: Input should be greater than or equal to 0'
    );
  });

  it('falls back to Error.message when response detail is absent', () => {
    expect(extractApiErrorMessage(new Error('Network Error'), 'Fallback')).toBe('Network Error');
  });

  it('returns fallback when error has no usable text', () => {
    expect(extractApiErrorMessage({}, 'Fallback message')).toBe('Fallback message');
    expect(extractApiErrorMessage(null, 'Fallback message')).toBe('Fallback message');
  });
});
