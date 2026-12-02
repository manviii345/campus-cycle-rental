import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { request, setSession } from '../api.js'
import PasswordInput from '../PasswordInput.jsx'

export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [touched, setTouched] = useState({})
  const emailErr = touched.email && !/^[^@\s]+@thapar\.edu$/i.test(email) ? 'Use your Thapar email, ending in @thapar.edu' : ''
  const pwErr = touched.pw && !password ? 'Enter your password' : ''

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const data = await request('POST', '/api/auth/login', { email, password })
      setSession(data.token, data.user)
      navigate('/')
      window.location.reload()
    } catch (err) {
      if (err.data && err.data.verifyRequired) {
        navigate('/verify', { state: { email: err.data.email || email, demoCode: err.data.demoCode, expiresInMinutes: err.data.expiresInMinutes, resendWaitSeconds: err.data.resendWaitSeconds } })
        return
      }
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <div>
          <p className="eyebrow">Thapar campus rentals</p>
          <h1>Your next ride is already <em>on campus.</em></h1>
          <p>Borrow a cycle from a fellow student for a class, a day or a week - and hand it back when you are done.</p>
          <ul className="hero-points">
            <li>Only Thapar email IDs can join</li>
            <li>Pick exact pickup and return times</li>
            <li>Fair late-fine rules, shown to both sides</li>
          </ul>
        </div>
        <div className="art" aria-hidden="true"><div className="t2" /><div className="t1"><small>CAMPUS RIDE</small><b>Rs. 60 / hour</b><span>pickup at your hostel gate</span></div></div>
      </div>
      <div className="auth-form">
      <div className="card">
        <h2>Log in</h2>
        {error && <div className="error">{error}</div>}
        <form onSubmit={submit}>
          <label>Thapar email ID</label>
          <input className={emailErr ? 'invalid' : ''} type="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched({ ...touched, email: true })} placeholder="yourname_be24@thapar.edu" required />
          {emailErr && <p className="field-error">{emailErr}</p>}
          <label>Password</label>
          <PasswordInput value={password} invalid={!!pwErr} onChange={(e) => setPassword(e.target.value)} onBlur={() => setTouched({ ...touched, pw: true })} required />
          {pwErr && <p className="field-error">{pwErr}</p>}
          <div className="button-row">
            <button type="submit" disabled={busy}>{busy ? <><span className="spin" />Logging in</> : 'Log in'}</button>
          </div>
        </form>
        <p className="muted">New here? <Link to="/register">Create an account</Link></p>
      </div>
      </div>
    </div>
  )
}
