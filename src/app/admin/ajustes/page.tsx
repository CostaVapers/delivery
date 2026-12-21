import { isAdmin } from '@/lib/auth'
import { getSetting } from '@/lib/settings'
import { holdHours } from '@/lib/stock'
import { telegramState } from '@/lib/telegram'
import HoldForm from '../HoldForm'
import SettingsForm from '../SettingsForm'
import TelegramBox from '../TelegramBox'

export default async function Settings() {
  if (!(await isAdmin())) return null
  const [phone, hours, tg] = await Promise.all([getSetting('whatsapp'), holdHours(), telegramState()])
  return (
    <>
      <div className="panel"><TelegramBox tg={tg} /></div>
      <div className="panel"><HoldForm hours={hours} /></div>
      <div className="panel"><SettingsForm phone={phone} /></div>
      <p className="mut" style={{ fontSize: '.88rem' }}>
        La contraseña del panel se cambia en Vercel, en la variable ADMIN_PASSWORD. Al cambiarla se cierran todas las sesiones.
      </p>
    </>
  )
}
