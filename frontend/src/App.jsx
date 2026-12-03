import { useEffect, useState } from 'react'
import { Routes, Route, Link, Navigate, useNavigate, NavLink } from 'react-router-dom'
import { getUser, clearSession, request } from './api.js'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import Browse from './pages/Browse.jsx'
import CycleDetail from './pages/CycleDetail.jsx'
import MyCycles from './pages/MyCycles.jsx'
import Bookings from './pages/Bookings.jsx'
import Notifications from './pages/Notifications.jsx'
import Profile from './pages/Profile.jsx'
import Testimonials from './pages/Testimonials.jsx'
import VerifyEmail from './pages/VerifyEmail.jsx'
import Icon from './Icon.jsx'
import UiHost from './UiHost.jsx'
import NotFound from './pages/NotFound.jsx'

// Sends the user to /login when they open a page that needs an account.
function Protected({ children }) {
  if (!getUser()) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  const navigate = useNavigate()
  const [unread, setUnread] = useState(0)
  const user = getUser()

  // Poll unread notifications lightly while logged in (FR-21).
  useEffect(() => {
    if (!user) return
    const load = () =>
      request('GET', '/api/notifications')
        .then((list) => setUnread(list.filter((n) => !n.read).length))
        .catch(() => {})
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [user])

  function logout() {
    // Clear the local session first so one click always logs out, even if the
    // server call is slow or fails; the server-side session is ended after.
    clearSession()
    request('POST', '/api/auth/logout').catch(() => {})
    navigate('/login')
    window.location.reload()
  }

  return (
    <>
      <UiHost />
      <nav className="nav">
        <Link className="brand" to="/"><span className="mark"><Icon name="bike" /></span>Campus Cycle Rental</Link>
        {user ? (
          <>
            <div className="nav-links">
              <NavLink to="/" end><span className="ico"><Icon name="search" /></span>Browse</NavLink>
              <NavLink to="/my-cycles"><span className="ico"><Icon name="bike" /></span>My Cycles</NavLink>
              <NavLink to="/bookings"><span className="ico"><Icon name="list" /></span>Bookings</NavLink>
              <NavLink to="/testimonials"><span className="ico"><Icon name="star" /></span>Testimonials</NavLink>
              <NavLink to="/notifications"><span className="ico"><Icon name="bell" />{unread > 0 && <i className="dot" />}</span>Notifications</NavLink>
            </div>
            <span className="spacer" />
            <Link to="/profile">{user.name}</Link>
            <a href="#" onClick={(e) => { e.preventDefault(); logout() }}>Log out</a>
          </>
        ) : (
          <>
            <span className="spacer" />
            <Link to="/login">Log in</Link>
            <Link to="/register">Register</Link>
          </>
        )}
      </nav>

      <Routes>
        <Route path="/" element={<Protected><Browse /></Protected>} />
        <Route path="/login" element={<Login />} />
        <Route path="/verify" element={<VerifyEmail />} />
        <Route path="/register" element={<Register />} />
        <Route path="/cycles/:id" element={<Protected><CycleDetail /></Protected>} />
        <Route path="/my-cycles" element={<Protected><MyCycles /></Protected>} />
        <Route path="/bookings" element={<Protected><Bookings /></Protected>} />
        <Route path="/notifications" element={<Protected><Notifications /></Protected>} />
        <Route path="/testimonials" element={<Testimonials />} />
        <Route path="/profile" element={<Protected><Profile /></Protected>} />
        <Route path="*" element={<NotFound />} />
      </Routes>

      <footer className="site-footer">
        <span>Campus Cycle Rental</span>
        <span className="dot-sep">&middot;</span>
        <span>Peer-to-peer cycle rentals at Thapar University</span>
        <span className="dot-sep">&middot;</span>
        <Link to="/testimonials">Testimonials</Link>
      </footer>
    </>
  )
}
