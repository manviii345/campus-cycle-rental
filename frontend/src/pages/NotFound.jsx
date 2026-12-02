import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="page-narrow">
      <div className="empty">
        <div className="empty-art">&#128690;</div>
        <h2>This road does not lead anywhere</h2>
        <p className="muted">The page you opened does not exist. Head back and find a cycle.</p>
        <p><Link className="btn primary" to="/">Back to browse</Link></p>
      </div>
    </div>
  )
}
