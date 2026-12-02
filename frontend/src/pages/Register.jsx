import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { request, setSession } from '../api.js'
import PasswordInput from '../PasswordInput.jsx'

// FR-01: one account type - every user can both list cycles and rent them.
export default function Register() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [touched, setTouched] = useState({})
  const errs = {
    name: !form.name.trim() ? 'Enter your full name' : '',
    email: !/^[^@\s]+@thapar\.edu$/i.test(form.email) ? 'Use your Thapar email, ending in @thapar.edu' : '',
    phone: form.phone && !/^\d{10}$/.test(form.phone) ? 'Phone number must be exactly 10 digits' : '',
    password: form.password.length < 6 ? 'Use at least 6 characters' : '',
  }
  const show = (k) => (touched[k] && errs[k] ? errs[k] : '')
  const blur = (k) => () => setTouched({ ...touched, [k]: true })
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (form.phone && !/^\d{10}$/.test(form.phone)) {
      setError('Phone number must be exactly 10 digits')
      return
    }
    setBusy(true)
    try {
      const data = await request('POST', '/api/auth/register', form)
      if (data.verifyRequired) {
        navigate('/verify', { state: { email: data.email, demoCode: data.demoCode, expiresInMinutes: data.expiresInMinutes, resendWaitSeconds: data.resendWaitSeconds } })
        return
      }
      setSession(data.token, data.user)
      navigate('/')
      window.location.reload()
    } catch (err) {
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
          <h1>List your cycle. <em>Rent theirs.</em></h1>
          <p>One account does both. Your cycle earns while you sit in class, and you get a ride when you need one.</p>
          <ul className="hero-points">
            <li>Free to join with your Thapar email ID</li>
            <li>You set your price and availability</li>
            <li>Both sides confirm pickup and return</li>
          </ul>
        </div>
        <div className="art" aria-hidden="true"><div className="t2" /><div className="t1"><small>CAMPUS RIDE</small><b>Rs. 60 / hour</b><span>pickup at your hostel gate</span></div></div>
      </div>
      <div className="auth-form">
      <div className="card">
        <h2>Create your account</h2>
        {error && <div className="error">{error}</div>}
        <form onSubmit={submit}>
          <label>Full name</label>
          <input className={show('name') ? 'invalid' : ''} value={form.name} onChange={set('name')} onBlur={blur('name')} required />
          {show('name') && <p className="field-error">{show('name')}</p>}
          <label>Thapar email ID</label>
          <input className={show('email') ? 'invalid' : ''} type="email" value={form.email} onChange={set('email')} onBlur={blur('email')} placeholder="yourname_be24@thapar.edu" required />
          {show('email') ? <p className="field-error">{show('email')}</p> : <p className="muted">Only Thapar University email IDs (ending in @thapar.edu) can create an account.</p>}
          <label>Phone (10 digits)</label>
          <input className={show('phone') ? 'invalid' : ''} value={form.phone} onChange={set('phone')} onBlur={blur('phone')} inputMode="numeric" maxLength={10} placeholder="9876543210" />
          {show('phone') && <p className="field-error">{show('phone')}</p>}
          <label>Password (min 6 characters)</label>
          <PasswordInput value={form.password} invalid={!!show('password')} onChange={set('password')} onBlur={blur('password')} required />
          {show('password') && <p className="field-error">{show('password')}</p>}
          <div className="button-row">
            <button type="submit" disabled={busy}>{busy ? <><span className="spin" />Creating</> : 'Register'}</button>
          </div>
        </form>
        <p className="muted">Already have an account? <Link to="/login">Log in</Link></p>
      </div>
      </div>
    </div>
  )
}
