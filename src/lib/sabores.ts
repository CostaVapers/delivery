/**
 * Los 30 sabores del Vapsolo King Pro 65K, con su foto oficial recortada en public/sabores/<slug>.webp.
 * `es` es lo que se lee debajo del nombre (y también se encuentra en el buscador); `tint` es el color del
 * propio pod y da el resplandor de la tarjeta. `have` marca los que había en tienda al montar el catálogo.
 */
/** Los paisajes están en src/app/tienda.ts. */
export type Sky = 'ocaso' | 'selva' | 'limon' | 'rosa' | 'oro' | 'laguna' | 'cielo' | 'noche' | 'mar'
export type Sabor = { slug: string; name: string; es: string; tint: string; sky: Sky; have?: true }

export const SABORES: Sabor[] = [
  { slug: 'strawberry-banana', name: 'Strawberry Banana', es: 'Fresa y plátano', tint: '#ff743e', sky: 'ocaso', have: true },
  { slug: 'kiwi-passion-fruit-guava', name: 'Kiwi Passion Fruit Guava', es: 'Kiwi, maracuyá y guayaba', tint: '#4fe0a0', sky: 'selva', have: true },
  { slug: 'lemon-lime', name: 'Lemon Lime', es: 'Limón y lima', tint: '#f5ea2c', sky: 'limon', have: true },
  { slug: 'cherry-lemon', name: 'Cherry Lemon', es: 'Cereza y limón', tint: '#ff5189', sky: 'rosa', have: true },
  { slug: 'peach-mango-pineapple', name: 'Peach Mango Pineapple', es: 'Melocotón, mango y piña', tint: '#ffc43b', sky: 'oro', have: true },
  { slug: 'triple-melon', name: 'Triple Melon', es: 'Tres melones', tint: '#3fe3b5', sky: 'laguna', have: true },
  { slug: 'sex-on-the-beach', name: 'Sex on the Beach', es: 'Melocotón, naranja, arándano rojo y limón', tint: '#7cc8ff', sky: 'cielo', have: true },
  { slug: 'blueberry-sour-raspberry', name: 'Blueberry Sour Raspberry', es: 'Arándano y frambuesa ácida', tint: '#3d66ff', sky: 'noche', have: true },
  { slug: 'strawberry-kiwi', name: 'Strawberry Kiwi', es: 'Fresa y kiwi', tint: '#1ebbff', sky: 'mar', have: true },
  { slug: 'black-ice-dragon-fruit-strawberry', name: 'Black Ice Dragon Fruit Strawberry', es: 'Fruta del dragón y fresa con hielo', tint: '#b8407a', sky: 'rosa' },
  { slug: 'blue-razz-cherry-ice', name: 'Blue Razz Cherry Ice', es: 'Frambuesa azul y cereza con hielo', tint: '#e58bff', sky: 'noche' },
  { slug: 'cherry-cola', name: 'Cherry Cola', es: 'Cereza y cola', tint: '#ff8ddd', sky: 'rosa' },
  { slug: 'coco-loco', name: 'Coco Loco', es: 'Coco', tint: '#f7e83c', sky: 'limon' },
  { slug: 'cotton-candy', name: 'Cotton Candy', es: 'Algodón de azúcar', tint: '#ee8bff', sky: 'cielo' },
  { slug: 'fizzy-cherry', name: 'Fizzy Cherry', es: 'Cereza con gas', tint: '#5fe9f2', sky: 'laguna' },
  { slug: 'grape-burst', name: 'Grape Burst', es: 'Uva', tint: '#ffc478', sky: 'oro' },
  { slug: 'happy-ranch', name: 'Happy Ranch', es: '', tint: '#78e0ff', sky: 'mar' },
  { slug: 'lemon-mint', name: 'Lemon Mint', es: 'Limón y menta', tint: '#c8f03a', sky: 'selva' },
  { slug: 'love-66', name: 'Love 66', es: '', tint: '#ff57ab', sky: 'rosa' },
  { slug: 'melon-pineapple-banana', name: 'Melon Pineapple Banana', es: 'Melón, piña y plátano', tint: '#ffdc33', sky: 'oro' },
  { slug: 'mint-ice', name: 'Mint Ice', es: 'Menta con hielo', tint: '#52f0d2', sky: 'laguna' },
  { slug: 'mixed-berry', name: 'Mixed Berry', es: 'Frutos del bosque', tint: '#d43fff', sky: 'noche' },
  { slug: 'monster-mango', name: 'Monster Mango', es: 'Mango', tint: '#ffd04a', sky: 'ocaso' },
  { slug: 'peach-berry', name: 'Peach Berry', es: 'Melocotón y frutos rojos', tint: '#8263ff', sky: 'noche' },
  { slug: 'pina-colada', name: 'Piña Colada', es: 'Piña y coco', tint: '#4fe8c8', sky: 'laguna' },
  { slug: 'pink-lemonade', name: 'Pink Lemonade', es: 'Limonada rosa', tint: '#ff9db8', sky: 'cielo' },
  { slug: 'strawberry-mango', name: 'Strawberry Mango', es: 'Fresa y mango', tint: '#ffd633', sky: 'oro' },
  { slug: 'strawberry-redbull-ice', name: 'Strawberry Redbull Ice', es: 'Fresa y bebida energética con hielo', tint: '#ff6b70', sky: 'ocaso' },
  { slug: 'strawberry-watermelon', name: 'Strawberry Watermelon', es: 'Fresa y sandía', tint: '#8fe8ff', sky: 'mar' },
  { slug: 'watermelon-ice', name: 'Watermelon Ice', es: 'Sandía con hielo', tint: '#b8f032', sky: 'selva' },
]

export const skyOf = (slug: string | null) => SABORES.find((s) => s.slug === slug)?.sky ?? null
export const tintOf = (slug: string | null) => SABORES.find((s) => s.slug === slug)?.tint ?? null
