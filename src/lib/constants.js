export const WHATSAPP_NUMBER = '2290151221222'
export const WHATSAPP_DISPLAY = '+229 01 51 22 12 22'

export const STORES = [
  {
    id: 'cotonou',
    city: 'Cotonou',
    area: 'Sikècodji · von Mafri',
    address: 'Boutique Yobu, zone Sikècodji / von Mafri, Cotonou.',
    note: 'Notre boutique historique, au cœur de Cotonou.',
    phone: '2290151221222',
  },
  {
    id: 'calavi',
    city: 'Calavi',
    area: 'Bidossessi',
    address:
      'Carrefour Bidossessi, juste avant l’ex-supermarché Azima, maison des entreprises (portail bleu), en face de la boutique BAJAJ.',
    note: 'En prenant le trafic local, demandez la maison des entreprises à Bidossessi.',
    phone: '2290190105378',
  },
  {
    id: 'porto-novo',
    city: 'Porto-Novo',
    area: 'Gbodje · Octogone',
    address:
      'Carrefour Gbodje, en face de la station Octogone, Porto-Novo.',
    note: 'Boutique réouverte — venez nombreux.',
    phone: '2290197669861',
  },
]

export const CATEGORY_META = {
  'Audio & Karaoké': { icon: 'speaker', blurb: 'Enceintes, karaoké, micros' },
  'Ventilation & Solaire': { icon: 'sun', blurb: 'Ventilateurs, panneaux, lampes' },
  'Électroménager': { icon: 'plug', blurb: 'Cuisine et petit équipement' },
  'Maison & Rangement': { icon: 'home', blurb: 'Ranger, décorer, organiser' },
  'Beauté & Soins': { icon: 'sparkles', blurb: 'Savons, gommages, soins' },
  'Accessoires & Gadgets': { icon: 'smartphone', blurb: 'Power banks, montres, supports' },
}

export const CATEGORIES = Object.keys(CATEGORY_META)
