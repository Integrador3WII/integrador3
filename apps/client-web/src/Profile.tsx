import { useEffect, useState, type FormEvent } from 'react';
import { portalRpc } from '@textilflow/shared/portal';

export type Address = { id?: string; recipient_name: string; phone: string; address_line: string; city: string; reference: string | null };
export type Profile = { full_name: string | null; phone: string | null; address: Address | null };
const emptyAddress: Address = { recipient_name: '', phone: '', address_line: '', city: '', reference: '' };

export function CustomerProfile({ email, onSaved }: { email: string; onSaved: (profile: Profile) => void }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [address, setAddress] = useState<Address>(emptyAddress);
  const [useAddress, setUseAddress] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    portalRpc<Profile>('customer_profile').then(data => {
      if (active) { setProfile(data); setAddress(data.address ?? emptyAddress); setUseAddress(!!data.address); }
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [retry]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!profile || busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await portalRpc<Profile>('customer_save_profile', {
        p_full_name: profile.full_name, p_phone: profile.phone, p_address: useAddress ? address : null,
      });
      setProfile(result); setAddress(result.address ?? emptyAddress); onSaved(result); setMessage('Tu perfil está guardado.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <section className="client-profile portal-card" aria-labelledby="profile-title">
    <p className="portal-kicker">Tu espacio TextilFlow</p><h1 id="profile-title">Mi perfil</h1>
    <p>{email}</p>
    {error && <p className="portal-error" role="alert">{error} {!profile && <button onClick={() => setRetry(v => v + 1)}>Reintentar perfil</button>}</p>}
    {!profile && !error && <p role="status">Consultando tu perfil…</p>}
    {profile && <form onSubmit={save}><fieldset disabled={busy} className="portal-stack">
      <legend>Datos de contacto</legend>
      <label>Nombre completo<input autoComplete="name" required minLength={2} maxLength={120} value={profile.full_name ?? ''}
        onChange={e => setProfile({ ...profile, full_name: e.target.value })} /></label>
      <label>Teléfono<input type="tel" autoComplete="tel" maxLength={30} value={profile.phone ?? ''}
        onChange={e => setProfile({ ...profile, phone: e.target.value })} /></label>
      {!profile.address && <label className="client-checkbox"><input type="checkbox" checked={useAddress} onChange={e => setUseAddress(e.target.checked)} />Agregar dirección de entrega</label>}
      {useAddress && <fieldset className="portal-stack"><legend>Dirección de entrega</legend>
        <label>Destinatario<input required minLength={2} maxLength={120} autoComplete="shipping name" value={address.recipient_name}
          onChange={e => setAddress({ ...address, recipient_name: e.target.value })} /></label>
        <label>Teléfono de entrega<input required minLength={5} maxLength={30} autoComplete="shipping tel" type="tel" value={address.phone}
          onChange={e => setAddress({ ...address, phone: e.target.value })} /></label>
        <label>Dirección<input required minLength={5} maxLength={250} autoComplete="shipping street-address" value={address.address_line}
          onChange={e => setAddress({ ...address, address_line: e.target.value })} /></label>
        <label>Ciudad<input required minLength={2} maxLength={100} autoComplete="shipping address-level2" value={address.city}
          onChange={e => setAddress({ ...address, city: e.target.value })} /></label>
        <label>Referencia<textarea maxLength={300} value={address.reference ?? ''} onChange={e => setAddress({ ...address, reference: e.target.value })} /></label>
      </fieldset>}
      <button disabled={busy}>{busy ? 'Guardando…' : 'Guardar perfil'}</button>
      {message && <p className="store-notice" role="status">{message}</p>}
    </fieldset></form>}
  </section>;
}
