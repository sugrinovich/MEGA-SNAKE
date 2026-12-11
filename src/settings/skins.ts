export const SKINS = [
  { id: 'emerald', description: 'Яркая изумрудная чешуя со светлым узором.', kind: 'snake', name: 'Изумрудная', price: 0, tint: 0xffffff, filter: 'none' },
  { id: 'forest', description: 'Приглушённые лесные оттенки зелёной чешуи.', kind: 'snake', name: 'Лесная', price: 10, tint: 0x9acc70, filter: 'brightness(.8) sepia(.3)' },
  { id: 'ruby', description: 'Рубиновое яблоко с ярким зелёным листочком.', kind: 'apple', name: 'Рубиновое', price: 0, tint: 0xffffff, filter: 'none' },
  { id: 'sunset', description: 'Тёплый золотисто-красный оттенок спелого яблока.', kind: 'apple', name: 'Закатное', price: 10, tint: 0xffb06b, filter: 'sepia(.3) saturate(1.3)' },
  { id: 'jungle-beetle', description: 'Жук джунглей с прочным панцирем. Базовый облик.', kind: 'beetle', name: 'Джунглевый', price: 0, tint: 0xffffff, filter: 'none' },
  { id: 'jungle-traps', description: 'Набор джунглей: каменные шипы, хищный цветок и споровый гриб.', kind: 'trap', name: 'Джунгли', price: 0, tint: 0xffffff, filter: 'none' },
] as const;
