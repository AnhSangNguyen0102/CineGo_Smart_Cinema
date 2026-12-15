import { describe, expect, it } from 'vitest';
import { getFoodImage } from './foodImages';

const item = (name: string, category: string, image_url: string | null = null) => ({
  name,
  category,
  image_url,
});

describe('getFoodImage', () => {
  it('prefers the image set on the item', () => {
    expect(getFoodImage(item('Bắp rang bơ M', 'Bắp', 'https://cdn.example/pop.jpg'))).toBe(
      'https://cdn.example/pop.jpg'
    );
  });

  it('picks a bundled illustration from the demo menu names', () => {
    expect(getFoodImage(item('Bắp rang bơ L', 'Bắp'))).toBe('/food/popcorn-butter.svg');
    expect(getFoodImage(item('Bắp phô mai L', 'Bắp'))).toBe('/food/popcorn-cheese.svg');
    expect(getFoodImage(item('Coca-Cola L', 'Nước'))).toBe('/food/cola.svg');
    expect(getFoodImage(item('Pepsi L', 'Nước'))).toBe('/food/soda-blue.svg');
    expect(getFoodImage(item('Nước suối', 'Nước'))).toBe('/food/water.svg');
    expect(getFoodImage(item('Combo 1 bắp + 1 nước', 'Combo'))).toBe('/food/combo-1.svg');
    expect(getFoodImage(item('Combo 1 bắp + 2 nước', 'Combo'))).toBe('/food/combo-2.svg');
  });
});
