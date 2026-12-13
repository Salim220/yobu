import { WHATSAPP_NUMBER } from './constants'

const formatter = new Intl.NumberFormat('fr-FR')

export function formatPrice(value) {
  const number = Number(value) || 0
  return `${formatter.format(number)} F`
}

export function formatDate(value) {
  if (!value) return '—'
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value))
  } catch {
    return '—'
  }
}

export function relativeDate(value) {
  if (!value) return 'jamais'
  const diff = Date.now() - new Date(value).getTime()
  const days = Math.floor(diff / (24 * 60 * 60 * 1000))
  if (days <= 0) return 'aujourd’hui'
  if (days === 1) return 'hier'
  if (days < 30) return `il y a ${days} jours`
  const months = Math.floor(days / 30)
  return `il y a ${months} mois`
}

export function whatsappLinkTo(number, message) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

export function whatsappLink(message) {
  return whatsappLinkTo(WHATSAPP_NUMBER, message)
}

export function orderLink(product, origin = typeof window !== 'undefined' ? window.location.origin : '') {
  const lines = [
    'Bonjour Yobu 👋',
    '',
    `Je souhaite commander : ${product.name}`,
    `Prix affiché : ${formatPrice(product.price)}`,
  ]
  if (origin && product.slug) lines.push(`Lien : ${origin}/produit/${product.slug}`)
  lines.push('', 'Merci de me confirmer la disponibilité et les modalités de retrait ou de livraison.')
  return whatsappLink(lines.join('\n'))
}
