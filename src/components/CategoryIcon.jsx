import { Home, Plug, Smartphone, Sparkles, Speaker, Sun } from 'lucide-react'

const icons = {
  speaker: Speaker,
  sun: Sun,
  plug: Plug,
  home: Home,
  sparkles: Sparkles,
  smartphone: Smartphone,
}

export default function CategoryIcon({ name, size = 22 }) {
  const Icon = icons[name] || Home
  return <Icon size={size} strokeWidth={1.8} />
}
