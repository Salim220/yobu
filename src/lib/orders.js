const VISITOR_KEY = 'yobu_visitor_id'

function createId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  } catch {
    /* ignore */
  }
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function visitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY)
    if (!id) {
      id = createId()
      localStorage.setItem(VISITOR_KEY, id)
    }
    return id
  } catch {
    return ''
  }
}

/**
 * Enregistre une intention de commande au clic sur « Commander ».
 * L’appel est volontairement silencieux : il ne doit jamais gêner l’ouverture
 * de WhatsApp. Aucune donnée personnelle n’est transmise, seulement un
 * identifiant anonyme de navigateur pour regrouper les clics rapprochés.
 */
export function trackOrder(product, source = 'product') {
  if (!product?.id) return
  try {
    const body = JSON.stringify({
      productId: product.id,
      visitorId: visitorId(),
      source,
    })
    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {
    /* ignore */
  }
}
