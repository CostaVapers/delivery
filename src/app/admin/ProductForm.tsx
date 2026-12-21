'use client'
import Link from 'next/link'
import { useActionState, useRef, useState } from 'react'
import type { Product } from '@/lib/catalog'
import { VapeArt } from '../VapeArt'
import { saveProduct, type FormState } from './actions'

/** Reduce la foto en el navegador: sube más rápido y no choca con el límite de Vercel. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale)
    c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.88))
    return blob ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file
  } catch {
    return file
  }
}

export default function ProductForm({ product }: { product: Product | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProduct, {})
  const [preview, setPreview] = useState<string | null>(product?.image ?? null)
  // La foto oficial que trae la web no se quita; solo se puede tapar con otra.
  const [official, setOfficial] = useState(product?.cutout ?? false)
  const [name, setName] = useState(product?.name ?? '')
  const [remove, setRemove] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    const small = await shrink(f)
    const dt = new DataTransfer()
    dt.items.add(small)
    e.target.files = dt.files
    setPreview(URL.createObjectURL(small))
    setRemove(false)
    setOfficial(false)
  }

  return (
    <form action={action}>
      <input type="hidden" name="id" value={product?.id ?? ''} />
      <input type="hidden" name="stockSeen" value={product?.stock ?? 0} />
      <input type="hidden" name="removePhoto" value={remove ? 'on' : ''} />

      <div className="row between" style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: '1.3rem' }}>{product ? 'Editar sabor' : 'Nuevo sabor'}</h2>
        <Link className="sbtn" href="/admin">
          ← Volver
        </Link>
      </div>

      <div className="panel">
        <div className="photo">
          <div className={`pic${official ? ' cut' : ''}`} style={product?.tint ? { ['--tint' as string]: product.tint } : undefined}>{preview && !remove ? <img src={preview} alt="" /> : <VapeArt seed={name || 'nuevo'} />}</div>
          <div>
            <input ref={fileRef} type="file" name="photo" accept="image/*" onChange={onFile} hidden />
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="sbtn" onClick={() => fileRef.current?.click()}>
                {preview && !remove ? 'Cambiar foto' : 'Subir foto'}
              </button>
              {preview && !remove && !official && (
                <button
                  type="button"
                  className="sbtn danger"
                  onClick={() => {
                    setRemove(true)
                    if (fileRef.current) fileRef.current.value = ''
                  }}
                >
                  Quitar foto
                </button>
              )}
            </div>
            <p className="mut" style={{ fontSize: '.85rem', margin: '8px 0 0' }}>
              {official ? 'Es la foto oficial de Vapsolo. Si subes otra, se usará la tuya.' : 'Mejor cuadrada y con fondo oscuro. Al quitarla vuelve la oficial o, si no hay, un dibujo.'}
            </p>
          </div>
        </div>
      </div>

      <div className="panel">
        <label className="field">
          <span>Sabor</span>
          <input className="input" name="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Strawberry Kiwi" />
        </label>
        <label className="field">
          <span>Qué lleva, en español (opcional)</span>
          <input className="input" name="description" maxLength={600} defaultValue={product?.description ?? ''} placeholder="Ej. Fresa y kiwi" />
        </label>
        <div className="two">
          <label className="field">
            <span>Marca</span>
            <input className="input" name="brand" required maxLength={40} defaultValue={product?.brand ?? 'Vapsolo'} />
          </label>
          <label className="field">
            <span>Stock (unidades)</span>
            <input className="input" name="stock" type="number" min={0} required inputMode="numeric" defaultValue={product?.stock ?? 0} />
          </label>
        </div>
        <div className="two">
          <label className="field">
            <span>Precio (€)</span>
            <input className="input" name="price" required inputMode="decimal" defaultValue={product ? String(product.priceCents / 100).replace('.', ',') : '12'} />
          </label>
          <label className="field">
            <span>Caladas</span>
            <input className="input" name="puffs" inputMode="numeric" defaultValue={product?.puffs ?? 65000} placeholder="Ej. 65000" />
          </label>
        </div>
        <label className="switch" style={{ marginBottom: 12 }}>
          <input type="checkbox" name="visible" defaultChecked={product?.visible ?? true} /> Visible en la tienda
        </label>
        <br />
        <label className="switch">
          <input type="checkbox" name="priceAll" /> Poner este precio a todos los sabores de la marca
        </label>
      </div>

      {state.error && <p className="err">{state.error}</p>}
      <button className="btn" disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  )
}
