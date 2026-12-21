'use client'

export default function Confirm({ action, id, message, label = 'Borrar' }: { action: (fd: FormData) => Promise<void>; id: number; message: string; label?: string }) {
  return (
    <form action={action} onSubmit={(e) => !confirm(message) && e.preventDefault()}>
      <input type="hidden" name="id" value={id} />
      <button className="sbtn danger">{label}</button>
    </form>
  )
}
