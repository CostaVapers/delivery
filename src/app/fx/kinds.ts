import type { Product } from '@/lib/catalog'
import { plain } from '../tienda'

/** Las piezas 3D que flotan alrededor del pod. Salen del nombre y de «Qué lleva», como los gustos. */
export type Kind =
  | 'strawberry' | 'banana' | 'kiwi' | 'lemon' | 'lime' | 'cherry' | 'mango' | 'pineapple' | 'coconut' | 'passion'
  | 'guava' | 'watermelon' | 'melon' | 'peach' | 'blueberry' | 'raspberry' | 'orange' | 'grape' | 'dragon' | 'mint'
  | 'ice' | 'cotton'

const RULES: [RegExp, Kind[]][] = [
  [/fresa|strawberry/, ['strawberry']],
  [/platano|banana/, ['banana']],
  [/kiwi/, ['kiwi']],
  [/limon|lemon/, ['lemon']],
  [/\blima\b|lime/, ['lime']],
  [/cereza|cherry/, ['cherry']],
  [/mango/, ['mango']],
  [/pina\b|pineapple|colada/, ['pineapple']],
  [/coco/, ['coconut']],
  [/maracuya|passion/, ['passion']],
  [/guayaba|guava/, ['guava']],
  [/sandia|watermelon/, ['watermelon']],
  [/(?<!water)melon/, ['melon']],
  [/melocoton|peach/, ['peach']],
  [/arandano|blueberry/, ['blueberry']],
  [/frambuesa|raspberry|razz/, ['raspberry']],
  [/frutos del bosque|mixed berry/, ['blueberry', 'raspberry']],
  [/naranja|orange/, ['orange']],
  [/\buva\b|grape/, ['grape']],
  [/dragon/, ['dragon']],
  [/menta|mint/, ['mint']],
  [/hielo|\bice\b|energetica|redbull/, ['ice']],
  [/algodon|cotton|candy/, ['cotton']],
  [/limonada|lemonade/, ['lemon']],
  [/cola\b/, ['cherry', 'ice']],
]

/** Sin pistas (un sabor nuevo con nombre raro): una mezcla de costa. */
const FALLBACK: Kind[] = ['mango', 'lemon', 'strawberry']

export function kindsOf(p: Product | undefined): Kind[] {
  if (!p) return FALLBACK
  const t = plain(`${p.name} ${p.description}`)
  const out: Kind[] = []
  for (const [re, ks] of RULES) if (re.test(t)) for (const k of ks) if (!out.includes(k)) out.push(k)
  // «Tres melones»: sandía y melón juntos.
  if (/triple melon|tres melones/.test(t)) for (const k of ['watermelon', 'melon'] as Kind[]) if (!out.includes(k)) out.push(k)
  return out.length ? out : FALLBACK
}
