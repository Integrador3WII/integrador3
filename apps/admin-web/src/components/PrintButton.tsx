import { useState } from 'react';

export default function PrintButton({ label, run }: { label: string; run: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <div className="print-action">
    <button type="button" className="catalog-button" aria-disabled={busy} onClick={async () => {
      if (busy) return;
      setBusy(true);
      setError('');
      try { await run(); }
      catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo preparar la impresión.'); }
      finally { setBusy(false); }
    }}>{busy ? 'Preparando impresión…' : label}</button>
    {error && <p role="alert" className="users-message error">{error}</p>}
  </div>;
}
