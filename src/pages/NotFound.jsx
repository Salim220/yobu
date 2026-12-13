import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="container page">
      <div className="empty-state notfound">
        <span className="notfound__code">404</span>
        <h1>Cette page n’existe pas</h1>
        <p>Le lien est peut-être ancien, ou l’article a été retiré du catalogue.</p>
        <div className="notfound__actions">
          <Link to="/" className="btn btn--primary">
            <ArrowLeft size={17} /> Retour à l’accueil
          </Link>
          <Link to="/catalogue" className="btn btn--ghost">
            Voir le catalogue
          </Link>
        </div>
      </div>
    </div>
  )
}
