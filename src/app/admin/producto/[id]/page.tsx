import { notFound } from 'next/navigation'
import { isAdmin } from '@/lib/auth'
import { getProduct } from '@/lib/catalog'
import ProductForm from '../../ProductForm'

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return null
  const { id } = await params
  if (id === 'nuevo') return <ProductForm product={null} />
  const product = await getProduct(Number(id))
  if (!product) notFound()
  return <ProductForm product={product} />
}
