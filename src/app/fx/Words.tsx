import { Fragment } from 'react'

/** Un texto partido en palabras, para que suban una detrás de otra. Se lee igual que el texto entero. */
export default function Words({ text, from = 0 }: { text: string; from?: number }) {
  const words = text.split(/\s+/).filter(Boolean)
  return (
    <>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="w" style={{ ['--i' as string]: from + i }}>
            <span>{w}</span>
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </>
  )
}
