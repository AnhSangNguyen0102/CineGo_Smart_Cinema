import type { FoodItem } from '../../api/orders';

/** Strip Vietnamese diacritics and lowercase, so names match regardless of accents. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();
}

/**
 * Picture for a concession item: its own image_url when the admin set one, otherwise a bundled
 * illustration (public/food) chosen from the item's name and category.
 */
export function getFoodImage(item: Pick<FoodItem, 'name' | 'category' | 'image_url'>): string {
  if (item.image_url) return item.image_url;

  const name = normalize(item.name);
  const category = normalize(item.category);

  if (category.includes('combo') || name.includes('combo')) {
    return /2 nuoc|2 ly|doi/.test(name) ? '/food/combo-2.svg' : '/food/combo-1.svg';
  }
  if (name.includes('suoi') || name.includes('water') || name.includes('aquafina'))
    return '/food/water.svg';
  if (name.includes('pepsi') || name.includes('7up') || name.includes('sprite'))
    return '/food/soda-blue.svg';
  if (
    category.includes('nuoc') ||
    category.includes('drink') ||
    name.includes('coca') ||
    name.includes('cola')
  ) {
    return '/food/cola.svg';
  }
  if (name.includes('pho mai') || name.includes('cheese') || name.includes('caramel'))
    return '/food/popcorn-cheese.svg';
  return '/food/popcorn-butter.svg';
}
