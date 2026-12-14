import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR } from './store.js'

export const ORDERS_FILE = path.join(DATA_DIR, 'orders.json')
export const ORDER_STATUSES = ['new', 'confirmed', 'delivered', 'cancelled']

// Deux clics du même visiteur sur le même article dans cette fenêtre comptent
// comme une seule demande (avec un compteur de clics) pour ne pas polluer la
// vue d’ensemble.
const DEDUPE_WINDOW_MS = 30 * 60 * 1000
const MAX_ORDERS = 5000

export function readOrders() {
  try {
    const list = JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8'))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function writeOrders(list) {
  const tmp = `${ORDERS_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8')
  fs.renameSync(tmp, ORDERS_FILE)
}

function clientKey(visitorId, ip, userAgent) {
  const base = visitorId
    ? `visitor:${visitorId}`
    : `agent:${ip || 'unknown'}|${userAgent || 'unknown'}`
  return crypto.createHash('sha256').update(base).digest('hex').slice(0, 24)
}

export function recordOrderClick({ product, visitorId, source, ip, userAgent }) {
  const orders = readOrders()
  const now = new Date()
  const key = clientKey(visitorId, ip, userAgent)
  const recent = orders.find(
    (order) =>
      order.productId === product.id &&
      order.clientKey === key &&
      order.status === 'new' &&
      now.getTime() - new Date(order.lastClickAt || order.createdAt || 0).getTime() < DEDUPE_WINDOW_MS,
  )

  if (recent) {
    recent.clicks = (Number(recent.clicks) || 1) + 1
    recent.lastClickAt = now.toISOString()
    recent.updatedAt = now.toISOString()
    writeOrders(orders)
    return { order: recent, merged: true }
  }

  const order = {
    id: crypto.randomUUID(),
    productId: product.id,
    productName: product.name,
    productSlug: product.slug || '',
    productImage: product.image || '',
    price: Number(product.price) || 0,
    status: 'new',
    source: source || 'site',
    clientKey: key,
    clicks: 1,
    note: '',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    lastClickAt: now.toISOString(),
  }

  const next = [order, ...orders].slice(0, MAX_ORDERS)
  writeOrders(next)
  return { order, merged: false }
}

export function listOrders() {
  return readOrders().sort(
    (a, b) =>
      new Date(b.lastClickAt || b.createdAt || 0).getTime() -
      new Date(a.lastClickAt || a.createdAt || 0).getTime(),
  )
}

export function updateOrder(id, { status, note }) {
  const orders = readOrders()
  const order = orders.find((entry) => entry.id === id)
  if (!order) return null

  const now = new Date().toISOString()
  order.status = status
  order.updatedAt = now
  if (note !== undefined) order.note = String(note || '').slice(0, 300)

  if (status === 'confirmed' || status === 'delivered') {
    if (!order.confirmedAt) order.confirmedAt = now
  }
  if (status === 'delivered') order.deliveredAt = order.deliveredAt || now
  if (status === 'cancelled') order.cancelledAt = now
  if (status === 'new') {
    order.confirmedAt = null
    order.deliveredAt = null
    order.cancelledAt = null
  }

  writeOrders(orders)
  return order
}

export function deleteOrder(id) {
  const orders = readOrders()
  const index = orders.findIndex((entry) => entry.id === id)
  if (index === -1) return null
  const [removed] = orders.splice(index, 1)
  writeOrders(orders)
  return removed
}
