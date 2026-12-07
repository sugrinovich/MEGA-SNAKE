export const SKINS = [
  { id: 'emerald', kind: 'snake', name: 'Изумрудная', price: 0, tint: 0xffffff, filter: 'none' },
  { id: 'forest', kind: 'snake', name: 'Лесная', price: 10, tint: 0x9acc70, filter: 'brightness(.8) sepia(.3)' },
  { id: 'ruby', kind: 'apple', name: 'Рубиновое', price: 0, tint: 0xffffff, filter: 'none' },
  { id: 'sunset', kind: 'apple', name: 'Закатное', price: 10, tint: 0xffb06b, filter: 'sepia(.3) saturate(1.3)' },
] as const;
