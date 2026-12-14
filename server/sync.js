import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {
  PRODUCT_IMAGES_DIR,
  normalizeText,
  readProducts,
  readSyncState,
  upsertWhatsAppProducts,
  writeSyncState,
} from './store.js'
import { buildAdVisual } from './ad-image.js'

// Chaînes suivies par le compte WhatsApp du PC. Les noms servent à retrouver
// la conversation dans l’interface ; les identifiants `@newsletter` servent
// uniquement de repère (journalisation, diagnostic).
const DEFAULT_CHANNELS = [
  {
    id: '120363406934305288@newsletter',
    name: 'PLAZA STORE GROSSISTE CHINE',
  },
  {
    id: '120363402230228831@newsletter',
    name: 'AKUESLEY STORE UNIQUE',
  },
  {
    id: '120363400006807838@newsletter',
    name: 'MARTISTORE OFFICIEL',
  },
]

const MAX_IMAGES_PER_RUN = 45
const MAX_SCROLL_STEPS = 140

const status = {
  running: false,
  startedAt: null,
  lastError: null,
}

function channelConfig() {
  if (process.env.WA_CHANNELS) {
    try {
      const parsed = JSON.parse(process.env.WA_CHANNELS)
      const list = (Array.isArray(parsed) ? parsed : parsed?.channels || [])
        .filter((channel) => channel && channel.name)
        .map((channel) => ({ id: channel.id || '', name: String(channel.name).trim() }))
      if (list.length) return list
    } catch {
      /* configuration invalide : on garde les chaînes par défaut */
    }
  }
  if (process.env.WA_CHANNEL_NAME) {
    return [
      {
        id: process.env.WA_CHANNEL_ID || '',
        name: process.env.WA_CHANNEL_NAME,
      },
    ]
  }
  return DEFAULT_CHANNELS
}

export function syncStatus() {
  const channels = channelConfig()
  return {
    ...status,
    autoSync: process.env.AUTO_SYNC !== '0',
    // Sur un serveur distant, WhatsApp Desktop n'est pas accessible : l'API le signale à l'admin.
    available: process.env.WA_SYNC_AVAILABLE !== '0',
    channels: channels.map((channel) => channel.name),
    channel: channels.map((channel) => channel.name).join(', '),
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// WhatsApp (WebView2) peut utiliser un port dynamique si la variable
// WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS vaut --remote-debugging-port=0.
// Chromium écrit alors le port choisi dans DevToolsActivePort.
function devToolsPortFromProfile() {
  const packagesDir = path.join(process.env.LOCALAPPDATA || '', 'Packages')
  const candidates = []
  try {
    for (const entry of fs.readdirSync(packagesDir)) {
      if (!/WhatsAppDesktop/i.test(entry)) continue
      const file = path.join(packagesDir, entry, 'LocalCache', 'EBWebView', 'DevToolsActivePort')
      try {
        const stat = fs.statSync(file)
        const port = fs.readFileSync(file, 'utf8').split(/\r?\n/)[0].trim()
        if (/^\d{2,5}$/.test(port)) candidates.push({ port, mtime: stat.mtimeMs })
      } catch {
        /* ce profil n’expose pas de port de débogage */
      }
    }
  } catch {
    /* dossier Packages illisible */
  }
  candidates.sort((a, b) => b.mtime - a.mtime)
  return candidates[0]?.port || null
}

async function fetchTarget() {
  const ports = [
    ...new Set([process.env.WA_CDP_PORT, devToolsPortFromProfile(), '9223'].filter(Boolean)),
  ]
  for (const port of ports) {
    let list
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json`, {
        signal: AbortSignal.timeout(3000),
      })
      list = await response.json()
    } catch {
      continue
    }
    const target = list.find((t) => t.type === 'page' && t.url.includes('web.whatsapp.com'))
    if (target?.webSocketDebuggerUrl) return target
  }
  throw new Error(
    'WhatsApp Desktop est introuvable en mode débogage. Ouvrez WhatsApp Desktop (connecté au compte Yobu), vérifiez que WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS contient --remote-debugging-port=0, puis relancez WhatsApp.',
  )
}

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url)
    this.id = 0
    this.pending = new Map()
    this.ws.onmessage = (event) => {
      let message
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      if (!message.id || !this.pending.has(message.id)) return
      const { resolve, reject, timer } = this.pending.get(message.id)
      clearTimeout(timer)
      this.pending.delete(message.id)
      if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)))
      else resolve(message.result)
    }
  }

  async open() {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Connexion à WhatsApp Desktop expirée.')), 10000)
      this.ws.addEventListener('open', () => {
        clearTimeout(timer)
        resolve()
      })
      this.ws.addEventListener('error', () => {
        clearTimeout(timer)
        reject(new Error('Connexion au port de débogage de WhatsApp impossible.'))
      })
    })
    await this.send('Page.enable')
    await this.send('Runtime.enable')
  }

  send(method, params = {}, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const id = ++this.id
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`WhatsApp n’a pas répondu (${method}).`))
      }, timeout)
      this.pending.set(id, { resolve, reject, timer })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evaluate(expression, timeout = 30000) {
    const result = await this.send(
      'Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true, userGesture: true },
      timeout,
    )
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text || 'Erreur dans la page WhatsApp.')
    }
    return result.result?.value
  }

  close() {
    try {
      this.ws.close()
    } catch {
      /* ignore */
    }
  }
}

const headerExpr = `(() => {
  const h = document.querySelector('#main [data-testid="conversation-header"]') || document.querySelector('#main header');
  return h ? (h.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 120) : '';
})()`

const normalizeLabel = (value) =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()

// Clique une conversation/châne déjà visible dans la liste de gauche.
// On ignore les propositions « Suivre » de l’onglet Découvrir.
const clickChannelExpr = (name) => `(() => {
  const normalize = (value) => String(value || '').replace(/\\s+/g, ' ').trim().toUpperCase();
  const target = normalize(${JSON.stringify(name)});
  const roots = [
    document.querySelector('#pane-side'),
    document.querySelector('[data-testid="newsletter-tab-channel-list"]'),
    document.querySelector('[aria-label="Résultats de la recherche"]'),
    document.querySelector('[aria-label="Résultats de recherche"]'),
  ].filter(Boolean);
  if (!roots.length) return false;
  for (const root of roots) {
    for (const cell of root.querySelectorAll('[data-testid="cell-frame-container"]')) {
      const title = normalize(cell.querySelector('[title]')?.getAttribute('title') || '')
      const text = normalize(cell.innerText)
      if (!text.includes(target) && !title.includes(target)) continue
      if (/\\b(SUIVRE|FOLLOW)\\b/.test(text + ' ' + title)) continue
      cell.scrollIntoView({ block: 'center' })
      cell.click()
      return true
    }
  }
  return false;
})()`

const clickChannelsTabExpr = `(() => {
  const button = [...document.querySelectorAll('button')].find(
    (el) => (el.getAttribute('aria-label') || '') === 'Chaînes',
  );
  button?.click();
  return !!button;
})()`

const clickDiscussionsTabExpr = `(() => {
  const button = [...document.querySelectorAll('button')].find(
    (el) => (el.getAttribute('aria-label') || '') === 'Discussions',
  );
  button?.click();
  return !!button;
})()`

// La liste des chaînes est virtualisée : une chaîne suivie mais sans activité
// récente peut ne pas être rendue dans l’onglet « Chaînes ». On la retrouve
// alors par la recherche de l’onglet « Chaînes ».
const searchChannelExpr = (name) => `(() => {
  const inputs = [...document.querySelectorAll('[data-testid="chat-list-search-container"] input, #side input[type="text"]')];
  const input = inputs.find((el) => el.getBoundingClientRect().width > 0) || inputs[0];
  if (!input) return false;
  input.focus();
  input.select();
  const inserted = document.execCommand('insertText', false, ${JSON.stringify(name)});
  if (!inserted) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    setter.call(input, ${JSON.stringify(name)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return true;
})()`

async function waitForApp(cdp) {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const ready = await cdp.evaluate(`(() => {
      if (!document.querySelector('#pane-side')) return false;
      const text = document.body.innerText || '';
      return !/t[ée]l[ée]chargement des messages/i.test(text);
    })()`)
    if (ready) return
    await sleep(1500)
  }
  throw new Error(
    'WhatsApp Desktop n’a pas fini de se charger (« téléchargement des messages »). Patientez quelques instants, puis relancez la synchronisation.',
  )
}

async function ensureChannel(cdp, channel) {
  const readHeader = async () => {
    const header = await cdp.evaluate(headerExpr)
    return normalizeLabel(header).includes(normalizeLabel(channel.name)) ? header : ''
  }

  let header = await readHeader()
  if (header) return header

  const waitForHeader = async (rounds = 10) => {
    for (let i = 0; i < rounds && !header; i += 1) {
      await sleep(700)
      header = await readHeader()
    }
  }

  // Remise à zéro : après une recherche, le tiroir « Chaînes » peut rester
  // fermé alors que l’onglet semble actif. On repasse par « Discussions ».
  await cdp.evaluate(clickDiscussionsTabExpr)
  await sleep(800)
  await cdp.evaluate(clickChannelsTabExpr)
  await sleep(2000)

  // 1) Liste des chaînes suivies.
  for (let attempt = 0; attempt < 3 && !header; attempt += 1) {
    const clicked = await cdp.evaluate(clickChannelExpr(channel.name))
    if (clicked) await waitForHeader(12)
    if (!header) await sleep(700)
  }
  if (header) return header

  // 2) Recherche de l’onglet « Chaînes » : retrouve une chaîne suivie absente
  // de la liste virtualisée (par exemple si elle n’a aucun message non lu).
  const searched = await cdp.evaluate(searchChannelExpr(channel.name))
  if (searched) {
    await sleep(2400)
    for (let attempt = 0; attempt < 3 && !header; attempt += 1) {
      const clicked = await cdp.evaluate(clickChannelExpr(channel.name))
      if (clicked) await waitForHeader(12)
      if (!header) await sleep(900)
    }
  }
  if (header) return header

  throw new Error(
    `Impossible d’ouvrir la chaîne « ${channel.name} » dans WhatsApp Desktop. Vérifiez que le compte suit bien cette chaîne, puis relancez la synchronisation.`,
  )
}

const grabExpr = `(() => {
  const panel = document.querySelector('#main [data-testid="conversation-panel-messages"]');
  if (!panel) return { error: 'panel' };
  const dateEls = [...panel.querySelectorAll('span')].filter((n) => /^\\d{2}\\/\\d{2}\\/\\d{4}$/.test((n.textContent || '').trim()));
  const out = [];
  for (const node of panel.querySelectorAll('[data-testid^="conv-msg-"]')) {
    const id = node.getAttribute('data-id');
    if (!id) continue;
    let date = '';
    for (const el of dateEls) {
      if (el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) {
        date = (el.textContent || '').trim();
      }
    }
    const meta = node.querySelector('[data-testid="msg-meta"]');
    const metaText = meta ? (meta.innerText || '').replace(/\\s+/g, ' ').trim() : '';
    const timeMatch = metaText.match(/(\\d{1,2}:\\d{2})/);
    const imgs = [...node.querySelectorAll('img')];
    const hasImage = imgs.some((im) => (im.naturalWidth >= 200 && im.naturalHeight >= 200) || /^blob:/.test(im.src || ''));
    out.push({
      id,
      date,
      time: timeMatch ? timeMatch[1] : '',
      txt: (node.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 1500),
      hasImage,
    });
  }
  return { st: panel.scrollTop, sh: panel.scrollHeight, ch: panel.clientHeight, messages: out };
})()`

function stamp(message, index) {
  const [day, month, year] = (message.date || '').split('/').map(Number)
  if (!day || !month || !year) return index
  const [hours, minutes] = (message.time || '00:00').split(':').map(Number)
  return Date.UTC(year, month - 1, day, hours || 0, minutes || 0) / 1000 + index / 1000
}

async function collectMessages(cdp, channel, { knownIds = new Set(), stopWhenSeen = false } = {}) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1300,
    height: 1700,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await sleep(1200)

  await cdp.evaluate(`(() => {
    const panel = document.querySelector('#main [data-testid="conversation-panel-messages"]');
    if (!panel) return false;
    const button = [...document.querySelectorAll('#main button')]
      .find((b) => /jusqu.en bas/i.test(b.getAttribute('aria-label') || ''));
    if (button) button.click();
    panel.scrollTop = panel.scrollHeight;
    return true;
  })()`)
  await sleep(2500)

  const messages = new Map()
  let previousTop = -1
  let same = 0
  let lastHeight = -1
  let sameTop = 0
  let seenFrames = 0

  for (let step = 0; step < MAX_SCROLL_STEPS; step += 1) {
    if (step > 0 && step % 12 === 0) {
      const header = await cdp.evaluate(headerExpr)
      if (!normalizeLabel(header).includes(normalizeLabel(channel.name))) {
        throw new Error(
          `La conversation WhatsApp a changé pendant la lecture de « ${channel.name} ». Relancez la synchronisation.`,
        )
      }
    }
    const frame = await cdp.evaluate(grabExpr)
    if (!frame || frame.error) break
    for (const message of frame.messages || []) {
      const existing = messages.get(message.id)
      if (!existing) {
        messages.set(message.id, { ...message, order: messages.size })
      } else {
        // Une image peut n’être chargée qu’au passage suivant : on conserve
        // l’information dès qu’elle apparaît, même si le texte est inchangé.
        existing.hasImage = existing.hasImage || message.hasImage
        if ((message.txt || '').length > (existing.txt || '').length) {
          existing.txt = message.txt
        }
      }
    }

    // En mode incrémental, on s’arrête dès que deux écrans consécutifs ne
    // contiennent que des messages déjà lus : tout ce qui est au-dessus est
    // plus ancien et a donc déjà été traité.
    if (stopWhenSeen && (frame.messages || []).length) {
      const fresh = (frame.messages || []).filter((message) => !knownIds.has(message.id))
      seenFrames = fresh.length === 0 ? seenFrames + 1 : 0
      if (seenFrames >= 2 && step > 1) break
    }

    if (frame.st === previousTop && frame.sh === lastHeight) same += 1
    else same = 0
    previousTop = frame.st
    lastHeight = frame.sh
    if (frame.st <= 0) {
      sameTop += 1
      // WhatsApp charge l’historique plus ancien quand on reste en haut.
      // On laisse plusieurs cycles au réseau avant de conclure.
      if (sameTop >= 3) {
        await sleep(1500)
        const probe = await cdp.evaluate(grabExpr)
        const grew =
          probe &&
          !probe.error &&
          (probe.sh > frame.sh || (probe.messages || []).length > (frame.messages || []).length)
        if (grew) {
          sameTop = 0
          previousTop = probe.st
          lastHeight = probe.sh
          continue
        }
      }
      if (sameTop >= 20) break
    } else {
      sameTop = 0
    }
    if (same >= 40) break
    await cdp.evaluate(`(() => {
      const panel = document.querySelector('#main [data-testid="conversation-panel-messages"]');
      if (!panel) return false;
      panel.scrollTop = Math.max(0, panel.scrollTop - Math.round(panel.clientHeight * 0.75));
      return true;
    })()`)
    await sleep(1200)
  }

  const rows = [...messages.values()].sort((a, b) => stamp(a, a.order) - stamp(b, b.order))
  return rows
}

/* --------------------------------------------------------------- parsing */

function cleanCaption(raw) {
  const lines = String(raw || '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^\d+(?:[.,]\d+)?\s*(?:ko|mo|go)$/i.test(line))
    .filter((line) => !/^photo r[eé]el(?:le)?$/i.test(line))
    .filter((line) => !/^(transf[eé]r[eé]|modifi[eé] [aà].*)$/i.test(line))
    .filter((line) => !/^\d{1,2}:\d{2}$/.test(line))
    .filter((line) => !/^\d{1,3}$/.test(line))
    .filter((line) => !/^0:\d{2}$/.test(line))
  return lines.join('\n').replace(/[ \t]+/g, ' ').trim()
}

function cleanDescription(raw) {
  const lines = cleanCaption(raw).split('\n')
  const drop = [
    /cha[iî]ne\s+whatsapp/i,
    /whatsapp\s*:/i,
    /livraison\s+disponible/i,
    /merci pour votre confiance/i,
    /tr[eè]s bient[oô]t chez/i,
    /aku[ée]sley\s+store/i,
    /^\*?0\d[\d\s.]{7,}\*?$/,
    /^\*?(?:calavi|porto-novo|cotonou)\b[^:]*:/i,
  ]
  return lines
    .filter((line) => !drop.some((pattern) => pattern.test(line.trim())))
    .map((line) =>
      line
        .replace(/\b0\d(?:[\s.]?\d){8,}\b/g, '')
        .replace(/\bdans tout(?:e)?s? nos boutiques\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n')
    .trim()
}

function parsePrice(text) {
  const source = String(text || '')
  const amount = '(\\d{1,3}(?:[ .]\\d{3})+|\\d{2,6})'
  const money = '(?:f|fcfa|cfa|francs?)'
  const unitAfter = source.match(new RegExp(`${amount}\\s*${money}\\s*(?:l['’]?unit[eé]|la pi[eè]ce)\\b`, 'i'))
  if (unitAfter) {
    const value = Number(unitAfter[1].replace(/[ .]/g, ''))
    if (value >= 100 && value <= 500000) return value
  }
  const unitBefore = source.match(
    new RegExp(`(?:unit[eé]|l['’]?unit[eé]|la pi[eè]ce)[^\\d]{0,14}${amount}\\s*${money}\\b`, 'i'),
  )
  if (unitBefore) {
    const value = Number(unitBefore[1].replace(/[ .]/g, ''))
    if (value >= 100 && value <= 500000) return value
  }

  const matches = [...source.matchAll(new RegExp(`${amount}\\s*${money}\\b`, 'gi'))]
    .map((match) => {
      const index = match.index ?? 0
      return {
        value: Number(match[1].replace(/[ .]/g, '')),
        before: source.slice(Math.max(0, index - 36), index),
      }
    })
    .filter((match) => match.value >= 100 && match.value <= 500000)
  if (!matches.length) return 0

  const single = matches.find(
    (match) => !/(douzaine|lot de|carton|paquet|sachet|le lot)/i.test(match.before),
  )
  return (single || matches[0]).value
}

function extractCodes(text) {
  const codes = []
  const known = /\b(BTS|KTS|GTS|XJF)\s*[-:]?\s*(\d{3,5})\b/gi
  for (const match of String(text || '').matchAll(known)) {
    codes.push(`${match[1].toUpperCase()}-${match[2]}`)
  }
  const s = String(text || '').match(/\bS\s*[-:]?\s*(\d{2,5})/i)
  if (s) codes.push(`S-${s[1]}`)
  const w = String(text || '').match(/\bW(\d{3,4})\b/i)
  if (w) codes.push(`W${w[1]}`)
  const bare = String(text || '').match(/\bmodel[e]?\s*(?:BTS|KTS|BRODU|BRAADU|BRAUDU|KBROAD)?\s*[-:]?\s*(\d{3,4})\b/i)
  if (bare && !codes.length) codes.push(bare[1])
  return [...new Set(codes)]
}

function detectCategory(text) {
  const t = normalizeText(text)
  if (/\b(karaoke|enceinte|bass|woofer|micro|kts|bts|sonor|audio)\b/.test(t)) return 'Audio & Karaoké'
  if (/\b(ventilateur|solaire|panneau|lampe|torche|chargeable)\b/.test(t)) return 'Ventilation & Solaire'
  if (/\b(nebuleur|nebuliseur|machine a coudre|hachoir|cuisine|fufumix|electromenager|mixeur)\b/.test(t)) {
    return 'Électroménager'
  }
  if (
    /\b(savon|gommages?|beaute|peau|soutien gorge|corps|cosmetique|huile|creme|pommade|parfum|massage|visage|cheveux|ongle|maquillage)\b/.test(
      t,
    )
  ) {
    return 'Beauté & Soins'
  }
  if (
    /\b(powerbank|power bank|montres?|support telephone|genouillere|adaptateur|telephone|laser|porte cle|gadget|smart|cable|chargeur|ecouteur)\b/.test(
      t,
    )
  ) {
    return 'Accessoires & Gadgets'
  }
  return 'Maison & Rangement'
}

function buildName(text, category, codes) {
  const t = normalizeText(text)
  const code = codes[0] || ''
  const capacity = (text.match(/(\d{2,3}\s?000)\s*mah/i) || [])[1]
  const capacityLabel = capacity ? `${Number(capacity.replace(/\s/g, '')).toLocaleString('fr-FR')} mAh` : ''

  if (category === 'Audio & Karaoké') {
    if (/woofer/.test(t)) return code ? `Woofer ${code}` : 'Woofer'
    return code ? `Enceinte karaoké ${code}` : 'Enceinte karaoké'
  }
  if (category === 'Accessoires & Gadgets' && /power\s?bank|powerbank/.test(t)) {
    const label = code ? `Power bank ${code}` : 'Power bank'
    return capacityLabel ? `${label} — ${capacityLabel}` : label
  }
  if (category === 'Ventilation & Solaire' && /ventilateur/.test(t)) {
    return code ? `Ventilateur solaire ${code}` : 'Ventilateur solaire rechargeable'
  }
  if (category === 'Ventilation & Solaire' && /panneau/.test(t)) {
    const lamp = /lampe|torche/.test(t) ? ' + lampe IP65' : ''
    return code ? `Panneau solaire ${code}${lamp}` : `Panneau solaire${lamp}`
  }
  if (category === 'Ventilation & Solaire') return code ? `Lampe solaire ${code}` : 'Lampe solaire'
  if (category === 'Électroménager' && /machine a coudre/.test(t)) return 'Machine à coudre'
  if (category === 'Électroménager' && /hachoir/.test(t)) return 'Hachoir électrique'
  if (category === 'Beauté & Soins') {
    if (/savon/.test(t)) return 'Savon antiseptique'
    if (/soutien gorge/.test(t)) return 'Soutien-gorge adhésif'
    return fallbackName(text) || (code ? `Soin beauté ${code}` : 'Soin beauté')
  }
  if (category === 'Accessoires & Gadgets' && /montres?/.test(t)) {
    return code ? `Montre connectée ${code}` : 'Montre connectée'
  }
  if (category === 'Accessoires & Gadgets' && /porte cle|laser/.test(t)) return 'Porte-clés mini laser'
  if (category === 'Accessoires & Gadgets' && /adaptateur/.test(t)) return 'Adaptateur de prise'
  if (category === 'Accessoires & Gadgets' && /support.*telephone|pose telephone/.test(t)) return 'Support téléphone'
  if (/glaciere/.test(t)) {
    const lot = t.match(/lot de (\d+|trois|deux)/)
    const lotLabel = lot ? ` — lot de ${lot[1] === 'trois' ? 3 : lot[1] === 'deux' ? 2 : lot[1]}` : ''
    return `Glacière${code ? ` ${code}` : ''}${lotLabel}`
  }
  if (/etagere/.test(t)) {
    if (/chaussure/.test(t)) return 'Étagère à chaussures'
    return 'Étagère de rangement'
  }
  if (/seau/.test(t)) {
    const litres = t.match(/\b(\d{1,2})\s?(?:l|litres?)\b/)
    return litres ? `Seau avec couvercle ${litres[1]} L` : 'Seau avec couvercle'
  }
  if (/tuyau/.test(t)) return 'Tuyau d’arrosage'
  if (/souffleur/.test(t)) return 'Souffleur sans fil'
  if (/chiffre/.test(t)) return 'Chiffres lumineux'
  if (/tableau/.test(t)) return 'Tableau décoratif'
  if (/lumiere|led/.test(t)) return 'Lumière LED'
  if (/support.*telephone|pose telephone/.test(t)) return 'Support téléphone'
  if (/genouillere/.test(t)) return 'Genouillère élastique'
  if (/gobelet/.test(t)) return 'Gobelets'
  if (/passoir/.test(t)) return 'Passoire de cuisine'
  if (/bac|plastique/.test(t)) {
    if (/sachet|conservation/.test(t)) return 'Sachets plastiques'
    const litres = t.match(/\b(\d{2,3})\s?(?:l|litres?)\b/)
    return litres && Number(litres[1]) >= 10 ? `Bac plastique ${litres[1]} L` : 'Bac plastique'
  }
  if (code) return `Article ${code}`

  return fallbackName(text)
}

// Noms issus de légendes libres : on retire les prix, les formules de vente
// et les interpellations pour ne garder que la désignation du produit.
function fallbackName(text) {
  let phrase = cleanCaption(text)
    .split(/[.!?\n]/)[0]
    // Un prix cité au milieu d’une phrase marque la fin de la désignation.
    .replace(/\s+(?:à|a|pour)\s*\d[\d .,]*.*$/i, ' ')
    .replace(
      /\b(imm[ée]diatement|disponibles?|de retour|est de retour|d[ée]j[àa] l[àa]+|prix kdo+|kdo+|liquidation|liquider|mes amours|mes humains(?: pr[ée]f[ée]r[ée]s)?|les gens|la famille|sur vous|pour vous)\b.*$/gi,
      ' ',
    )
    .replace(/\s+[àa]\s*(?:seulement|peine)?\s*\d[\d .]*\s*(?:f|fcfa|cfa|francs?)\b.*$/gi, ' ')
    .replace(/\s+et\s+\d[\d .]*\s*(?:f|dz|la dz|la douzaine|unit[ée]s?)\b.*$/gi, ' ')
    .replace(/\bque vous avez tant r[ée]clam(?:er|[ée])\b/gi, ' ')
    .replace(/\s+pour (?:tous|toutes)\b/gi, '')
    .replace(/\b(votre|vos|ton|tes|mon|mes)\s+/gi, '')
    .replace(/\s+(?:est|sont)\s*$/gi, '')
    .replace(/\s+et\s+autres?\b/gi, '')
    .replace(/\s+(?:à|a|de|du|des|le|la|les|pour|avec|et|ou|en|sur|dans|que|qui|sont|est)$/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (phrase.length > 56 && phrase.includes(',')) {
    phrase = phrase.split(',')[0].trim()
  }
  if (phrase.length > 64) {
    const cut = phrase.slice(0, 64)
    phrase = cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut
  }
  phrase = phrase.replace(/[,;:\-–—]+$/, '').trim()
  if (phrase.length < 5) return ''
  return phrase.charAt(0).toUpperCase() + phrase.slice(1)
}

export function parseCandidates(rows, seenIds = new Set()) {
  const candidates = []
  const ignored = /(tiktok|abonnez|momo|faux compte|arnaque|livraison chez nous|reouverture|boutique de porto|concours|jeu concours|direct live|c.est fini|il ne reste plus|nous vendons|du genre)/i

  rows.forEach((message, index) => {
    if (seenIds.has(message.id)) return
    const text = cleanCaption(message.txt)
    if (!text || text.length < 20) return
    if (ignored.test(normalizeText(text))) return
    const price = parsePrice(text)
    if (!price) return

    const codes = extractCodes(text)
    const category = detectCategory(text)
    const name = buildName(text, category, codes)
    if (!name || name.length < 5) return
    // Les annonces uniquement promotionnelles (« Juste 2000f… », « Avec
    // seulement 1500f… ») ne décrivent aucun article : on ne crée pas de fiche.
    if (/^(juste|avec seulement|seulement|voici|profitez|des maintenant|pour ceux|ceux qui)\b/i.test(name)) return
    const confidence = codes.length > 0 || category !== 'Maison & Rangement' ? 'haute' : 'moyenne'

    candidates.push({
      sourceId: message.id,
      messageIndex: index,
      name,
      price,
      category,
      description: cleanDescription(text).slice(0, 700),
      confidence,
      date: message.date,
      time: message.time,
    })
  })

  return sortCandidates(dedupeCandidates(candidates))
}

function candidateKey(candidate) {
  const codes = extractCodes(candidate.name)
  return codes[0] ? `code:${codes[0]}` : `name:${normalizeText(candidate.name)}`
}

function dedupeCandidates(candidates) {
  const byKey = new Map()
  for (const candidate of candidates) {
    const key = candidateKey(candidate)
    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, candidate)
    } else if ((candidate.description || '').length > (existing.description || '').length) {
      byKey.set(key, {
        ...candidate,
        image: candidate.image || existing.image,
        imageMessageId: candidate.imageMessageId || existing.imageMessageId,
      })
    } else {
      if (!existing.image && candidate.image) existing.image = candidate.image
      if (!existing.imageMessageId && candidate.imageMessageId) {
        existing.imageMessageId = candidate.imageMessageId
      }
    }
  }
  return [...byKey.values()]
}

function sortCandidates(candidates) {
  return [...candidates].sort((a, b) => a.messageIndex - b.messageIndex)
}

/* --------------------------------------------------------------- images */

const CSS_ID = (id) => JSON.stringify(id)

async function captureImage(cdp, messageId) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const found = await cdp.evaluate(`(() => {
      const node = document.querySelector('#main [data-testid^="conv-msg-"][data-id=${CSS_ID(messageId)}]');
      if (!node) return false;
      node.scrollIntoView({ block: 'center' });
      return true;
    })()`)
    if (!found) return null
    await sleep(900 + attempt * 500)
    const dataUrl = await cdp.evaluate(`(() => {
      const node = document.querySelector('#main [data-testid^="conv-msg-"][data-id=${CSS_ID(messageId)}]');
      if (!node) return null;
      const images = [...node.querySelectorAll('img')]
        .filter((im) => im.naturalWidth >= 220 && im.naturalHeight >= 220)
        .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
      if (!images.length) return null;
      const image = images[0];
      try {
        const width = Math.min(900, image.naturalWidth);
        const height = Math.round(image.naturalHeight * (width / image.naturalWidth));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(image, 0, 0, width, height);
        return canvas.toDataURL('image/jpeg', 0.84);
      } catch {
        return null;
      }
    })()`)
    if (dataUrl?.startsWith('data:image/')) {
      const base64 = dataUrl.split(',')[1]
      const buffer = Buffer.from(base64, 'base64')
      if (buffer.length >= 9000) {
        const hash = crypto.createHash('sha1').update(messageId).digest('hex').slice(0, 10)
        const filename = `wa-${hash}.jpg`
        const target = path.join(PRODUCT_IMAGES_DIR, filename)
        if (!fs.existsSync(target)) fs.writeFileSync(target, buffer)
        const originalUrl = `/images/products/${filename}`

        // Chaque photo synchronisée devient un visuel publicitaire prêt à
        // publier : produit inchangé, lumière/netteté améliorées, décor sobre
        // et zones libres pour un titre ou un prix. En cas d’échec, on garde
        // simplement la photo d’origine.
        const adName = `ad-${hash}.jpg`
        const adTarget = path.join(PRODUCT_IMAGES_DIR, adName)
        try {
          if (!fs.existsSync(adTarget)) await buildAdVisual(target, adTarget)
          return {
            image: `/images/products/${adName}`,
            imageOriginal: originalUrl,
          }
        } catch (error) {
          console.warn('[sync] visuel publicitaire impossible :', error.message)
          return { image: originalUrl, imageOriginal: originalUrl }
        }
      }
    }
  }
  return null
}

function attachImages(candidates, rows) {
  const imageMessages = rows
    .map((message, index) => ({ ...message, index }))
    .filter((message) => message.hasImage)
  const used = new Set()
  let attached = 0

  for (const candidate of candidates) {
    const index = candidate.messageIndex
    let best = null
    let bestDistance = 99
    for (const image of imageMessages) {
      if (used.has(image.id)) continue
      const distance = Math.abs(image.index - index)
      if (distance > 2) continue
      // priorité à l'image qui précède la légende
      const score = distance + (image.index > index ? 0.5 : 0)
      if (score < bestDistance) {
        best = image
        bestDistance = score
      }
    }
    if (best) {
      candidate.imageMessageId = best.id
      used.add(best.id)
      attached += 1
    }
  }
  return attached
}

/* ------------------------------------------------------------------ run */

export async function runWhatsAppSync(options = {}) {
  if (status.running) throw new Error('Une synchronisation est déjà en cours.')
  status.running = true
  status.startedAt = new Date().toISOString()
  status.lastError = null
  const started = Date.now()
  const state = readSyncState()
  const seenIds = new Set(options.full ? [] : state.seenIds || [])
  const configs = channelConfig()
  let cdp

  try {
    const target = await fetchTarget()
    cdp = new Cdp(target.webSocketDebuggerUrl)
    await cdp.open()
    await waitForApp(cdp)

    const allRows = []
    const allCandidates = []
    const channelResults = []
    const errors = []
    let imagesCaptured = 0

    // On priorise les fiches qui n’ont encore aucune photo : sans cela, la
    // limite d’images par passage était consommée par les produits déjà
    // illustrés et les nouveaux articles restaient sans visuel.
    const existingProducts = readProducts()
    const productsWithImage = new Set(
      existingProducts.filter((product) => product.image && product.sourceId).map((p) => p.sourceId),
    )
    const productsWithoutImage = new Set(
      existingProducts.filter((product) => !product.image && product.sourceId).map((p) => p.sourceId),
    )

    for (const channel of configs) {
      try {
        const header = await ensureChannel(cdp, channel)
        const rows = await collectMessages(cdp, channel, {
          knownIds: seenIds,
          stopWhenSeen: !options.full,
        })
        const candidates = parseCandidates(rows, seenIds)
        const withImages = attachImages(candidates, rows)

        let captured = 0
        const toCapture = candidates
          .filter((candidate) => candidate.imageMessageId)
          .filter((candidate) => !productsWithImage.has(candidate.sourceId))
          .sort(
            (a, b) =>
              Number(!productsWithoutImage.has(a.sourceId)) -
              Number(!productsWithoutImage.has(b.sourceId)),
          )
        for (const candidate of toCapture) {
          if (imagesCaptured >= MAX_IMAGES_PER_RUN) break
          const visual = await captureImage(cdp, candidate.imageMessageId)
          if (visual) {
            candidate.image = visual.image
            candidate.imageOriginal = visual.imageOriginal
            captured += 1
            imagesCaptured += 1
            productsWithImage.add(candidate.sourceId)
            productsWithoutImage.delete(candidate.sourceId)
          }
        }

        // les messages lus ne seront pas réanalysés au prochain passage
        for (const row of rows) seenIds.add(row.id)
        for (const candidate of candidates) {
          candidate.sourceChannel = channel.name
          allCandidates.push(candidate)
        }
        allRows.push(...rows)
        channelResults.push({
          name: channel.name,
          id: channel.id,
          header,
          messagesScanned: rows.length,
          candidates: candidates.length,
          candidatesWithImage: withImages,
          imagesCaptured: captured,
        })
      } catch (error) {
        errors.push({ channel: channel.name, message: error.message })
      }
    }

    if (!channelResults.length) {
      throw new Error(
        errors.length
          ? `Aucune chaîne n’a pu être lue. ${errors
              .map((error) => `${error.channel} : ${error.message}`)
              .join(' · ')}`
          : 'Aucune chaîne WhatsApp n’est configurée.',
      )
    }

    const candidates = sortCandidates(dedupeCandidates(allCandidates))
    const summary = upsertWhatsAppProducts(candidates)
    const finishedAt = new Date().toISOString()
    const nextSeen = [...seenIds]
    for (const candidate of candidates) {
      if (candidate.sourceId && !nextSeen.includes(candidate.sourceId)) nextSeen.push(candidate.sourceId)
    }

    const details = {
      messagesScanned: allRows.length,
      candidates: candidates.length,
      candidatesWithImage: allCandidates.filter(
        (candidate) => candidate.imageMessageId || candidate.image,
      ).length,
      imagesCaptured,
      channels: channelResults,
    }

    const result = {
      ok: errors.length === 0,
      partial: errors.length > 0,
      ranAt: finishedAt,
      durationMs: Date.now() - started,
      channel: channelResults.map((channel) => channel.name).join(', '),
      channels: channelResults,
      errors,
      summary,
      details,
    }

    const errorMessage = errors.length
      ? `Lecture partielle — ${errors
          .map((error) => `${error.channel} : ${error.message}`)
          .join(' · ')}`
      : null

    writeSyncState({
      lastRun: finishedAt,
      lastResult: {
        ranAt: finishedAt,
        summary,
        details,
        channels: channelResults,
        errors,
      },
      lastError: errorMessage,
      seenIds: nextSeen.slice(-1800),
      channel: result.channel,
    })
    status.lastError = errorMessage
    return result
  } catch (error) {
    status.lastError = error.message
    writeSyncState({ ...readSyncState(), lastError: error.message, lastAttempt: new Date().toISOString() })
    throw error
  } finally {
    status.running = false
    status.startedAt = null
    try {
      await cdp?.send('Emulation.clearDeviceMetricsOverride', {}, 4000)
    } catch {
      /* ignore */
    }
    cdp?.close()
  }
}
