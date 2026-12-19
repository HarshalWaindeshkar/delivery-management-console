import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Dices, Loader2 } from 'lucide-react';
import { Overlay } from './ui';
import { api, errorMessage } from '../services/api';

const empty = { customerName: '', storeId: '', customerLatitude: '', customerLongitude: '', amount: '' };

export default function CreateOrderModal({ open, onClose, onCreated }) {
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(empty);
    setErrors({});
    api.get('/stores').then((r) => setStores(r.data.data)).catch((e) => toast.error(errorMessage(e)));
  }, [open]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Quick demo helper: random point inside Nagpur
  const randomLocation = () =>
    setForm((f) => ({ ...f, customerLatitude: (21.09 + Math.random() * 0.08).toFixed(5), customerLongitude: (79.04 + Math.random() * 0.07).toFixed(5) }));

  const validate = () => {
    const e = {};
    if (form.customerName.trim().length < 2) e.customerName = 'Enter the customer’s name';
    if (!form.storeId) e.storeId = 'Choose a store';
    const lat = Number(form.customerLatitude), lng = Number(form.customerLongitude), amt = Number(form.amount);
    if (form.customerLatitude === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) e.customerLatitude = 'Latitude must be between -90 and 90';
    if (form.customerLongitude === '' || !Number.isFinite(lng) || lng < -180 || lng > 180) e.customerLongitude = 'Longitude must be between -180 and 180';
    if (form.amount === '' || !Number.isFinite(amt) || amt <= 0) e.amount = 'Amount must be greater than 0';
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const local = validate();
    setErrors(local);
    if (Object.keys(local).length) return;
    setSaving(true);
    try {
      const { data } = await api.post('/orders', {
        customerName: form.customerName.trim(),
        storeId: Number(form.storeId),
        customerLatitude: Number(form.customerLatitude),
        customerLongitude: Number(form.customerLongitude),
        amount: Number(form.amount),
      });
      toast.success(`Order #${data.data.id} created`);
      onCreated?.(data.data);
      onClose();
    } catch (err) {
      // surface server-side field errors next to the inputs
      const details = err.response?.data?.error?.details;
      if (Array.isArray(details)) setErrors(Object.fromEntries(details.map((d) => [d.field, d.message])));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const field = (name, label, props = {}) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} className={`input ${errors[name] ? 'border-rose-400' : ''}`} value={form[name]} onChange={set(name)} {...props} />
      {errors[name] && <p className="mt-1 text-xs text-rose-600">{errors[name]}</p>}
    </div>
  );

  return (
    <Overlay
      open={open}
      onClose={onClose}
      title="Create order"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button form="create-order" type="submit" className="btn-primary" disabled={saving}>
            {saving && <Loader2 size={14} className="animate-spin" />} Create order
          </button>
        </>
      }
    >
      <form id="create-order" onSubmit={submit} className="space-y-4" noValidate>
        {field('customerName', 'Customer name', { placeholder: 'e.g. Ananya Sharma', autoFocus: true })}
        <div>
          <label className="label" htmlFor="storeId">Store</label>
          <select id="storeId" className={`input ${errors.storeId ? 'border-rose-400' : ''}`} value={form.storeId} onChange={set('storeId')}>
            <option value="">Select a store…</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.address}</option>)}
          </select>
          {errors.storeId && <p className="mt-1 text-xs text-rose-600">{errors.storeId}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {field('customerLatitude', 'Customer latitude', { inputMode: 'decimal', placeholder: '21.1458' })}
          {field('customerLongitude', 'Customer longitude', { inputMode: 'decimal', placeholder: '79.0882' })}
        </div>
        <button type="button" className="btn-secondary btn-sm" onClick={randomLocation}><Dices size={13} /> Pick a random Nagpur location</button>
        {field('amount', 'Order amount (₹)', { inputMode: 'decimal', placeholder: '499' })}
      </form>
    </Overlay>
  );
}
