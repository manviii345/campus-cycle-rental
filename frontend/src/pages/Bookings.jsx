import { useEffect, useState } from 'react'
import { request, getUser, formatMoney } from '../api.js'
import { toast, ask } from '../ui.js'

const STATUS_LABEL = { PENDING: 'Requested', ACCEPTED: 'Accepted', ACTIVE: 'On rent', COMPLETED: 'Returned', REJECTED: 'Rejected', CANCELLED: 'Cancelled' }

// FR-14 booking history in two tabs: "My rentals" (as renter) and
// "Requests for my cycles" (as owner). All booking actions live here:
// accept/reject (FR-11), cancel (FR-15), payment (FR-17), pickup and return
// confirmation (FR-19/20), reviews (FR-23), issue reports (FR-24).
export default function Bookings() {
  const [tab, setTab] = useState('renter')
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const me = getUser()

  async function load(role = tab) {
    setError('')
    setLoading(true)
    try { setBookings(await request('GET', `/api/bookings/mine?role=${role}`)) } catch (err) { setError(err.message) }
    setLoading(false)
  }
  useEffect(() => { load(tab) }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps

  const CONFIRM = {
    reject: { title: 'Reject this request?', body: 'The renter will be told it was declined.', confirmLabel: 'Reject', danger: true },
    cancel: { title: 'Cancel this booking?', body: 'The other person will be notified.', confirmLabel: 'Cancel booking', danger: true },
    return: { title: 'Confirm the return?', body: 'This cannot be undone.', confirmLabel: 'Yes, confirm' },
  }

  async function act(id, action, body) {
    setError('')
    if (CONFIRM[action] && !(await ask(CONFIRM[action]))) return
    try {
      await request('POST', `/api/bookings/${id}/${action}`, body || {})
      toast(action === 'accept' ? 'Request accepted' : action === 'reject' ? 'Request rejected' : action === 'cancel' ? 'Booking cancelled' : action === 'pickup' ? 'Pickup confirmed' : 'Return confirmed')
      load()
    } catch (err) { setError(err.message) }
  }

  // Small inline forms replace the old browser popups (payment, review, issue report).
  const [panel, setPanel] = useState(null) // { id, kind: 'pay' | 'review' | 'report' }
  const [fields, setFields] = useState({})
  const notice = ''
  const setNotice = (m) => { if (m) toast(m) }

  function openPanel(id, kind) {
    setError(''); setNotice('')
    setFields(kind === 'pay' ? { method: 'UPI', reference: '' } : kind === 'review' ? { rating: '5', comment: '' } : { description: '' })
    setPanel({ id, kind })
  }

  async function submitPanel(e) {
    e.preventDefault()
    const { id, kind } = panel
    setError('')
    try {
      if (kind === 'pay') {
        await request('POST', `/api/bookings/${id}/payment`, { method: fields.method, transactionReference: fields.reference || undefined })
        setNotice('Payment recorded.')
      } else if (kind === 'review') {
        await request('POST', `/api/bookings/${id}/reviews`, { rating: Number(fields.rating), comment: fields.comment || undefined })
        setNotice('Thanks, your review was saved.')
      } else {
        await request('POST', `/api/bookings/${id}/report`, { description: fields.description })
        setNotice('Your issue report was sent.')
      }
      setPanel(null)
      load()
    } catch (err) { setError(err.message) }
  }

  const setField = (key) => (e) => setFields({ ...fields, [key]: e.target.value })

  function renderPanel(b) {
    if (!panel || panel.id !== b.id) return null
    return (
      <form className="card" onSubmit={submitPanel}>
        {panel.kind === 'pay' && (
          <>
            <label>Payment method</label>
            <select value={fields.method} onChange={setField('method')}>
              {['UPI', 'Cash', 'Card'].map((m) => <option key={m}>{m}</option>)}
            </select>
            <label>Transaction reference (optional)</label>
            <input value={fields.reference} onChange={setField('reference')} />
          </>
        )}
        {panel.kind === 'review' && (
          <>
            <label>Rating</label>
            <select value={fields.rating} onChange={setField('rating')}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}
            </select>
            <label>Short review (optional)</label>
            <textarea rows={3} value={fields.comment} onChange={setField('comment')} />
          </>
        )}
        {panel.kind === 'report' && (
          <>
            <label>Describe the issue (damage, late return, safety concern)</label>
            <textarea rows={3} value={fields.description} onChange={setField('description')} required />
          </>
        )}
        <div className="button-row">
          <button type="submit">{panel.kind === 'pay' ? 'Record payment' : panel.kind === 'review' ? 'Save review' : 'Send report'}</button>
          <button type="button" className="secondary" onClick={() => setPanel(null)}>Cancel</button>
        </div>
      </form>
    )
  }

  return (
    <div className="page">
      <h2>Bookings</h2>
      <div className="tabs">
        <button className={tab === 'renter' ? 'active' : ''} onClick={() => setTab('renter')}>My rentals</button>
        <button className={tab === 'owner' ? 'active' : ''} onClick={() => setTab('owner')}>Requests for my cycles</button>
      </div>
      {notice && <div className="notice">{notice}</div>}
      {error && <div className="error">{error}</div>}
      {loading && <div className="card skeleton"><div className="sk-line" /><div className="sk-line" /><div className="sk-line short" /></div>}
      {!loading && bookings.length === 0 && <div className="empty"><div className="empty-art">&#128203;</div><h3>Nothing here yet</h3><p className="muted">{tab === 'renter' ? 'Cycles you request will show up here.' : 'Requests for your cycles will show up here.'}</p></div>}

      {bookings.map((b) => {
        const iAmOwner = b.ownerId === me.id
        return (
          <div className="card" key={b.id}>
            <h3>{b.cycleTitle} <span className={`badge ${b.status}`}>{STATUS_LABEL[b.status] || b.status}</span>{b.lateDays > 0 && b.status === 'ACTIVE' && <span className="badge OVERDUE">Overdue</span>}</h3>
            <p className="muted">
              {b.startDate === b.endDate
                ? `${b.startDate}${b.startTime ? `, ${b.startTime} to ${b.endTime || ''}` : ''}`
                : `${b.startDate}${b.startTime ? ` ${b.startTime}` : ''} to ${b.endDate}${b.endTime ? ` ${b.endTime}` : ''}`}
              {' '}- <strong>{formatMoney(b.totalAmount)}</strong>
              {' '}- {iAmOwner ? `renter: ${b.renterName}` : `owner: ${b.ownerName}`}
            </p>

            {b.payment && (
              <p className="muted">
                Payment: {formatMoney(b.payment.amount)} via {b.payment.method || 'n/a'}
                {b.payment.transactionReference ? ` (ref ${b.payment.transactionReference})` : ''} - {b.payment.status}
              </p>
            )}

            {b.lateFeePerDay !== undefined && b.lateDays > 0 && (
              <p className="fee">
                Late return: {b.lateDays} overdue day{b.lateDays === 1 ? '' : 's'} x {formatMoney(b.lateFeePerDay)} ={' '}
                <strong>{formatMoney(b.fineAmount)}</strong>
                {b.fineFinal ? ' fine (counted up to the day the renter marked it returned; settle it between you)' : ' so far (still growing until the renter marks it returned)'}
              </p>
            )}
            {b.status === 'ACTIVE' && b.lateFeePerDay !== undefined && !b.lateDays && (
              <p className="muted">Late fine: {formatMoney(b.lateFeePerDay)} per day after {b.endDate}</p>
            )}

            {(b.status === 'ACCEPTED' || b.status === 'ACTIVE') && (
              <p className="muted">
                Pickup: owner {b.pickupOwnerConfirmedAt ? 'confirmed' : 'pending'},
                renter {b.pickupRenterConfirmedAt ? 'confirmed' : 'pending'}
                {' | '}Return: owner {b.returnOwnerConfirmedAt ? 'confirmed' : 'pending'},
                renter {b.returnRenterConfirmedAt ? 'confirmed' : 'pending'}
              </p>
            )}

            {b.otherPartyContact && (
              <p className="muted">
                Contact: {b.otherPartyContact.email}{b.otherPartyContact.phone ? `, ${b.otherPartyContact.phone}` : ''}
              </p>
            )}

            {b.reviews.length > 0 && (
              <p className="muted">
                Reviews: {b.reviews.map((r, i) => (
                  <span key={i}>{r.reviewerName} gave <span className="stars">{'★'.repeat(r.rating)}</span>{r.comment ? ` "${r.comment}"` : ''} </span>
                ))}
              </p>
            )}

            <div className="button-row">
              {iAmOwner && b.status === 'PENDING' && (
                <>
                  <button onClick={() => act(b.id, 'accept')}>Accept</button>
                  <button className="danger" onClick={() => act(b.id, 'reject')}>Reject</button>
                </>
              )}
              {!iAmOwner && (b.status === 'PENDING' || b.status === 'ACCEPTED') && (
                <button className="secondary" onClick={() => act(b.id, 'cancel')}>Cancel</button>
              )}
              {!iAmOwner && (b.status === 'ACCEPTED' || b.status === 'ACTIVE' || b.status === 'COMPLETED') && !b.payment && (
                <button onClick={() => openPanel(b.id, 'pay')}>Record payment</button>
              )}
              {b.status === 'ACCEPTED' && !(iAmOwner ? b.pickupOwnerConfirmedAt : b.pickupRenterConfirmedAt) && (
                <button onClick={() => act(b.id, 'pickup')}>Confirm pickup</button>
              )}
              {!iAmOwner && b.status === 'ACTIVE' && !b.returnRenterConfirmedAt && (
                <button onClick={() => act(b.id, 'return')}>Initiate return</button>
              )}
              {iAmOwner && b.status === 'ACTIVE' && !b.returnOwnerConfirmedAt && (
                <button onClick={() => act(b.id, 'return')} disabled={!b.returnRenterConfirmedAt}
                  title={b.returnRenterConfirmedAt ? '' : 'The renter initiates the return first'}>Mark returned</button>
              )}
              {b.status === 'COMPLETED' && (
                <button className="secondary" onClick={() => openPanel(b.id, 'review')}>Leave a review</button>
              )}
              {(b.status === 'ACTIVE' || b.status === 'COMPLETED') && (
                <button className="secondary" onClick={() => openPanel(b.id, 'report')}>Report an issue</button>
              )}
            </div>
            {renderPanel(b)}
          </div>
        )
      })}
    </div>
  )
}
