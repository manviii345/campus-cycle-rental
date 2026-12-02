import { useState } from 'react'

// Password box with a show/hide button.
export default function PasswordInput({ value, onChange, onBlur, invalid, ...rest }) {
  const [show, setShow] = useState(false)
  return (
    <div className={`pw ${invalid ? 'invalid' : ''}`}>
      <input type={show ? 'text' : 'password'} value={value} onChange={onChange} onBlur={onBlur} {...rest} />
      <button type="button" className="link pw-toggle" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
    </div>
  )
}
