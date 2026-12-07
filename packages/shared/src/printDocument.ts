export type PrintTable = { title: string; columns: string[]; rows: unknown[][] };
type PrintDocument = { title: string; facts?: [string, unknown][]; notes?: string[]; tables: PrintTable[] };

function escapeText(value: unknown) {
  return String(value ?? '—').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

export function printDate(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat('es-BO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/La_Paz' }).format(new Date(value))
    : '—';
}

export function buildPrintDocument({ title, facts = [], notes = [], tables }: PrintDocument) {
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>${escapeText(title)}</title>
    <style>
      @page { margin: 16mm }
      body { font: 11pt/1.4 system-ui,sans-serif; color: #17252b }
      header { border-bottom: 2px solid #17252b; padding-bottom: 8px }
      h1 { margin: 4px 0 } h2 { margin: 20px 0 8px; break-after: avoid; font-size: 13pt }
      dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 12px }
      dt { font-weight: bold } dd { margin: 0; overflow-wrap: anywhere }
      table { width: 100%; border-collapse: collapse; font-size: 9pt }
      th,td { text-align: left; border: 1px solid #9aa7ab; padding: 5px; overflow-wrap: anywhere }
      thead { display: table-header-group } tr { break-inside: avoid }
      p { overflow-wrap: anywhere }
    </style><body>
    <header><strong>TextilFlow</strong><h1>${escapeText(title)}</h1>
      <small>Generado el ${escapeText(printDate(new Date().toISOString()))} · Bolivia</small></header>
    <dl>${facts.map(([label, value]) => `<dt>${escapeText(label)}</dt><dd>${escapeText(value)}</dd>`).join('')}</dl>
    ${notes.map(note => `<p>${escapeText(note)}</p>`).join('')}
    ${tables.map(({ title: heading, columns, rows }) => `<h2>${escapeText(heading)}</h2>
      <table><thead><tr>${columns.map(column => `<th scope="col">${escapeText(column)}</th>`).join('')}</tr></thead>
      <tbody>${rows.length ? rows.map(row => `<tr>${row.map(cell => `<td>${escapeText(cell)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${columns.length}">Sin registros.</td></tr>`}</tbody></table>`).join('')}
    </body></html>`;
}

export function printDocument(documentData: PrintDocument) {
  const previousFocus = document.activeElement;
  const frame = document.createElement('iframe');
  frame.title = 'Vista de impresión de TextilFlow';
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  function removeFrame() {
    frame.remove();
    window.requestAnimationFrame(() => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected && document.activeElement === document.body) {
        previousFocus.focus();
      }
    });
  }
  return new Promise<void>((resolve, reject) => {
    const loadTimeout = window.setTimeout(() => {
      frame.remove();
      reject(new Error('No se pudo cargar la vista de impresión.'));
    }, 10000);
    frame.onload = () => {
      window.clearTimeout(loadTimeout);
      try {
        const printWindow = frame.contentWindow;
        if (!printWindow) throw new Error('No se pudo abrir la vista de impresión.');
        const cleanup = window.setTimeout(removeFrame, 300000);
        printWindow.addEventListener('afterprint', () => {
          window.clearTimeout(cleanup);
          removeFrame();
        }, { once: true });
        printWindow.focus();
        printWindow.print();
        resolve();
      } catch (error) {
        removeFrame();
        reject(error);
      }
    };
    frame.srcdoc = buildPrintDocument(documentData);
    document.body.append(frame);
  });
}

export async function collectPrintRows<T>(load: (page: number) => Promise<{ rows: T[]; count: number }>) {
  const first = await load(0);
  const rows = [...first.rows];
  for (let page = 1; rows.length < first.count; page++) {
    const next = await load(page);
    if (!next.rows.length) break;
    rows.push(...next.rows);
  }
  return rows;
}
