const boliviaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' });

export function todayInBolivia() {
  return boliviaDate.format(new Date());
}

export function effectiveQuoteStatus(status: string, validUntil?: string | null) {
  return status === 'sent' && validUntil && validUntil < todayInBolivia() ? 'expired' : status;
}

export type ShippingDetails = {
  shipping_recipient_name?: string | null;
  shipping_phone?: string | null;
  shipping_address?: string | null;
  shipping_neighborhood?: string | null;
  shipping_city?: string | null;
  shipping_department?: string | null;
  shipping_reference?: string | null;
};

export function deliveryDescription(method?: string | null, details: ShippingDetails = {}) {
  if (method !== 'delivery') return 'Recojo en taller';
  const { shipping_recipient_name, shipping_phone, shipping_address, shipping_neighborhood,
    shipping_city, shipping_department, shipping_reference } = details;
  return ['A domicilio', shipping_recipient_name, shipping_phone,
    shipping_address?.trim() || 'Dirección no disponible',
    [shipping_neighborhood, shipping_city, shipping_department].filter(Boolean).join(', '), shipping_reference]
    .filter(Boolean).join(' · ');
}
