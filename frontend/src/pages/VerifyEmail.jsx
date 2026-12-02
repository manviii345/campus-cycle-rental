import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { request, setSession } from '../api.js'
import Icon from '../Icon.jsx'

// Email-verification step. Register and Login send the user here with
// { email, demoCode, expiresInMinutes, resendWaitSeconds } in router state.
// Demo mode: while the backend runs without an email service, the code is
// shown on this page instead of being emailed.
export default function VerifyEmail() {
  const navigate = useNavigate()
  const location = useLocation()
  const st = location.state || {}
  const email = st.email || ''
  const [demoCode, setDemoCode] = useState(st.demoCode || '')
  const resendWait = st.resendWaitSeconds || 30
  const expiresIn = st.expiresInMinutes || 15

  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [seconds, setSeconds] = useState(resendWait)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const refs = useRef([])

  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000)
    return () => clearInterval(t)
  }, [])

  function change(i, v) {
    const c = v.replace(/\D/g, '').slice(-1)
    const next = [...digits]; next[i] = c; setDigits(next)
    if (c && i < 5) refs.current[i + 1].focus()
  }
  function key(i, e) {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1].focus()
  }
  function paste(e) {
    const text = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6)
    if (!text) return
    e.preventDefault()
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < text.length; i++) next[i] = text[i]
    setDigits(next)
    refs.current[Math.min(text.length, 5)].focus()
  }

  async function verify(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const data = await request('POST', '/api/auth/verify', { email, code: digits.join('') })
      setSession(data.token, data.user)
      navigate('/')
      window.location.reload()
    } catch (err) {
      setError(err.message)
      if (err.status === 409 || err.status === 400) setDigits(['', '', '', '', '', ''])
    } finally {
      setBusy(false)
    }
  }

  async function resend(e) {
    e.preventDefault()
    setError('')
    try {
      const data = await request('POST', '/api/auth/resend', { email })
      setDemoCode(data.demoCode || '')
      setDigits(['', '', '', '', '', ''])
      setSeconds(data.resendWaitSeconds || resendWait)
      refs.current[0].focus()
    } catch (err) {
      setError(err.message)
    }
  }

  if (!email) {
    return (
      <div className="auth-wrap">
        <div className="auth-form">
          <div className="card verify">
            <h2>Nothing to verify</h2>
            <p className="muted">Register first and we will send a code to your Thapar email ID.</p>
            <p className="muted"><Link to="/register">Create an account</Link> &middot; <Link to="/login">Log in</Link></p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <div>
          <p className="eyebrow">One last step</p>
          <h1>Check your <em>Thapar inbox.</em></h1>
          <p>We send a 6-digit code to confirm the email is really yours. It keeps campus rentals limited to real students.</p>
        </div>
        <div className="art" aria-hidden="true"><div className="t2" /><div className="t1"><small>VERIFIED</small><b>Thapar student</b><span>cycle rental</span></div></div>
      </div>
      <div className="auth-form">
        <div className="card verify">
          <div className="verify-icon"><Icon name="mail" /></div>
          <h2>Enter your code</h2>
          <p className="muted">We sent it to <strong>{email}</strong>. It expires in {expiresIn} minutes.</p>
          {demoCode && <p className="demo-code">Demo mode: your code is <strong>{demoCode}</strong></p>}
          {error && <div className="error">{error}</div>}
          <form onSubmit={verify}>
            <div className="code-row" onPaste={paste}>
              {digits.map((d, i) => (
                <input key={i} ref={(el) => (refs.current[i] = el)} value={d} inputMode="numeric" maxLength={1}
                  aria-label={`Digit ${i + 1}`} onChange={(e) => change(i, e.target.value)} onKeyDown={(e) => key(i, e)} />
              ))}
            </div>
            <div className="button-row">
              <button type="submit" className="primary" disabled={busy || digits.some((d) => !d)}>
                {busy ? <><span className="spin" />Verifying</> : 'Verify and continue'}
              </button>
            </div>
          </form>
          <p className="muted resend">
            {seconds > 0 ? `Resend code in 0:${String(seconds).padStart(2, '0')}` : <a href="#resend" onClick={resend}>Resend code</a>}
            {' '}&middot; <Link to="/register">Wrong email?</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
