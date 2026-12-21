import { getWeek, listClosures } from '@/lib/agenda'
import { listPoints, listProducts } from '@/lib/catalog'
import { getSetting } from '@/lib/settings'
import AgeGate from './AgeGate'
import Shop from './Shop'
import Motion from './fx/Motion'
import Preloader from './fx/Preloader'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const [products, points, phone, week, closures] = await Promise.all([listProducts(), listPoints(), getSetting('whatsapp'), getWeek(), listClosures()])
  return (
    <>
      <Preloader />
      <Motion />
      <AgeGate />
      <Shop
        products={products}
        points={points.map(({ id, name, address }) => ({ id, name, address }))}
        phone={phone}
        week={week}
        closures={closures.map(({ from, to, start, end }) => ({ from, to, start, end }))}
      />
    </>
  )
}
