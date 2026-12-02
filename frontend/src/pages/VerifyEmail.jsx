import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../Icon.jsx'

// Design preview of the email-verification step (demo mode: no email is sent yet).
// Six boxes for the code, a resend timer, and a clear error state.
export default function VerifyEmail() {
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [seconds, setSeconds] = useState(42)
  const refs = useRef([])
  const email = 'manvi_be24@thapar.edu'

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
          <p className="muted">We sent it to <strong>{email}</strong>. It expires in 15 minutes.</p>
          <div className="code-row">
            {digits.map((d, i) => (
              <input key={i} ref={(el) => (refs.current[i] = el)} value={d} inputMode="numeric" maxLength={1}
                aria-label={`Digit ${i + 1}`} onChange={(e) => change(i, e.target.value)} onKeyDown={(e) => key(i, e)} />
            ))}
          </div>
          <div className="button-row">
            <button type="button" className="primary" disabled={digits.some((d) => !d)}>Verify and continue</button>
          </div>
          <p className="muted resend">
            {seconds > 0 ? `Resend code in 0:${String(seconds).padStart(2, '0')}` : <a href="#resend">Resend code</a>}
            {' '}&middot; <Link to="/register">Wrong email?</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
