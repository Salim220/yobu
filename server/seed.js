import fs from 'node:fs'
import { DATA_FILE, SEED_FILE, SYNC_STATE_FILE, readProducts } from './store.js'

const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'))
fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8')

// on repart d'une base propre : la prochaine synchronisation relira toutes les chaînes
try {
  const state = JSON.parse(fs.readFileSync(SYNC_STATE_FILE, 'utf8'))
  fs.writeFileSync(
    SYNC_STATE_FILE,
    JSON.stringify({ ...state, lastRun: null, seenIds: [], lastResult: null, lastError: null }, null, 2),
    'utf8',
  )
} catch {
  /* pas encore d'état de synchronisation */
}

console.log(`Catalogue réinitialisé : ${readProducts().length} produits.`)
console.log('La prochaine synchronisation relira toutes les chaînes WhatsApp.')
