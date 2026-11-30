// Cron cada 6 días — manda un recordatorio simple a todos los usuarios
// con push subscriptions activas para que vuelvan a la app.
// Protegido con CRON_SECRET igual que los otros crons.

import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import webpush from "web-push"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const MESSAGES = [
  { title: "💪 ¿Entrenaste hoy?", body: "Registrá tu rutina en Rendi y seguí tu progreso." },
  { title: "🍽️ ¿Ya trackeaste lo que comiste?", body: "Sac?le foto a tu plato y Rendi calcula los macros al instante." },
  { title: "📊 Tu progreso te espera", body: "Abrí Rendi y ves cómo venís con tus objetivos." },
  { title: "🔥 Seguí en racha", body: "Registrá tu comida y entrenamiento de hoy en Rendi." },
]

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization")
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  webpush.setVapidDetails(
    "mailto:hola@rendi.com.ar",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  )

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // Traer todas las suscripciones activas
  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")

  if (error || !subs?.length) {
    return NextResponse.json({ sent: 0, error: error?.message })
  }

  // Rotar mensajes según el día del mes para variar
  const msg = MESSAGES[new Date().getDate() % MESSAGES.length]

  let sent = 0
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ ...msg, url: "/app", icon: "/icon-192.png", badge: "/icon-192.png" })
      )
      sent++
    } catch (err: unknown) {
      // Limpiar suscripciones expiradas
      if ((err as { statusCode?: number })?.statusCode === 410) {
        await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint)
      }
    }
  }

  return NextResponse.json({ sent, message: msg.title })
}
