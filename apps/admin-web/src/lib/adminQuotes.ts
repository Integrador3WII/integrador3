import { todayInBolivia } from '@textilflow/shared/commerce';
import { supabase } from './supabase';
import { PAGE_SIZE } from './catalog';
import type { OrderRow } from './adminOrders';
export const quoteStates: Record<string,string> = { draft:'Borrador', submitted:'Solicitud recibida', under_review:'En revisión', sent:'Enviada al cliente', approved:'Aprobada', rejected:'Rechazada', expired:'Vencida', cancelled:'Cancelada' };
export type BulkLine = { position: number; product_name: string; sizes: Record<string, number>; color: string | null; design: unknown };
export type BulkOffer = { position: number; requested: string; size: string; color: string; price: string; quantity?: number };
export type LinkedOrder = { id: string; order_number: string };
export type QuoteAddress = { recipient_name?: string; phone?: string; address_line?: string; neighborhood?: string;
  city?: string; department?: string; reference?: string };
type ProductRequest = { product_name: string; quantity: number; requested_color: string | null; requested_size: string | null };
const fail = (error: {code?:string;message?:string} | null) => {
  if (!error) return;
  if (error.code === '42883' || error.code === 'PGRST202') {
    throw new Error('La operación de cotizaciones no está disponible en la base de datos. Contacta con soporte.');
  }
  throw new Error(['22023','P0001'].includes(error.code ?? '') ? error.message : 'No se pudo completar la operación. Revisa tu acceso y vuelve a intentarlo.');
};
export function moneyInput(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value)>99999999.99) throw new Error('Introduce importes no negativos con un máximo de dos decimales.');
  return Number(value);
}
export async function listAdminQuotes(page:number,status:string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  let query=supabase.from('quotes').select('*,customer:profiles!quotes_customer_id_fkey(full_name)',{count:'exact'});
  if (status === 'expired') query = query.or(`status.eq.expired,and(status.eq.sent,valid_until.lt.${todayInBolivia()})`);
  else if (status === 'sent') query = query.eq('status', status).or(`valid_until.is.null,valid_until.gte.${todayInBolivia()}`);
  else if (status) query = query.eq('status', status);
  const {data,count,error}=await query.order('created_at',{ascending:false}).order('id').range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
  fail(error); return {rows:(data??[]) as OrderRow[],count:count??0};
}
export async function listQuoteHistory(id: string, page: number) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const { data, count, error } = await supabase.from('quote_status_history')
    .select('id,from_status,to_status,note,created_at', { count: 'exact' })
    .eq('quote_id', id).order('created_at', { ascending: false }).order('id')
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
  fail(error);
  return { rows: (data ?? []) as OrderRow[], count: count ?? 0 };
}

export async function getAdminQuote(id:string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const [quote,items,pricing,totals,history]=await Promise.all([
    supabase.from('quotes').select('*,customer:profiles!quotes_customer_id_fkey(full_name,phone),address:customer_addresses!quotes_delivery_address_id_fkey(recipient_name,phone,address_line,neighborhood,city,department,reference),linked_order:orders!orders_quote_id_fkey(id,order_number),product_request:quote_product_requests(product_name,quantity,requested_color,requested_size),batches:quote_batches(position,product_name,sizes,color,design)').eq('id',id).single(),
    supabase.from('quote_items').select('*,design:designs(design_data),variant:product_variants(sku,color_name,size_code,fulfillment_mode,product:products(name)),services:quote_item_services(*,service:customization_services(name,unit_price,pricing_mode))').eq('quote_id',id).order('id'),
    supabase.from('v_quote_item_pricing').select('*').eq('quote_id',id).order('id'),
    supabase.from('v_quote_totals').select('*').eq('id',id).single(),
    supabase.from('quote_status_history').select('*').eq('quote_id',id).order('created_at',{ascending:false}).order('id').limit(20),
  ]);
  [quote,items,pricing,totals,history].forEach(r=>fail(r.error));
  const row = quote.data as OrderRow;
  const linked = row.linked_order as LinkedOrder | LinkedOrder[] | null;
  return {quote:row, address: row.address as QuoteAddress | null, linkedOrder: Array.isArray(linked) ? linked[0] : linked,
    batches: ((row.batches ?? []) as BulkLine[]).sort((a,b)=>a.position-b.position), productRequest: row.product_request as ProductRequest | null | undefined,
    items:(items.data??[]).map(item=>({...item,...pricing.data?.find(p=>p.id===item.id)})) as OrderRow[],totals:totals.data as OrderRow,history:(history.data??[]) as OrderRow[]};
}
export async function sendProductQuote(id: string, size: string, color: string, price: string,
  discount: string, shipping: string, validUntil: string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  if (!validUntil) throw new Error('Indica la fecha de vigencia.');
  const { error } = await supabase.rpc('admin_send_product_quote', {
    p_quote_id: id, p_size: size, p_color: color.trim(), p_unit_price: moneyInput(price),
    p_discount: moneyInput(discount), p_shipping: moneyInput(shipping), p_valid_until: validUntil,
  });
  fail(error);
}
export async function sendAdminQuote(id:string,prices:Record<string,string>,discount:string,shipping:string,validUntil:string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  if (!validUntil) throw new Error('Indica la fecha de vigencia.');
  const {error}=await supabase.rpc('admin_send_quote',{p_quote_id:id,p_items:Object.entries(prices).map(([id,price])=>({id,unit_price:moneyInput(price)})),p_discount:moneyInput(discount),p_shipping:moneyInput(shipping),p_valid_until:validUntil});
  fail(error);
}
export async function convertAdminQuote(id:string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const {data,error}=await supabase.rpc('convert_quote_to_order',{p_quote_id:id}); fail(error);
  if(typeof data!=='string') throw new Error('No se recibió el identificador del pedido. Actualiza la consulta antes de reintentar.');
  return data;
}

export async function sendBulkOffer(id:string, offers:BulkOffer[],discount:string,shipping:string,until:string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const {error}=await supabase.rpc('admin_send_bulk_offer',{p_quote_id:id,p_offers:offers.map(o=>({...o,color:o.color.trim(),price:moneyInput(o.price)})),
    p_discount:moneyInput(discount),p_shipping:moneyInput(shipping),p_valid_until:until});
  fail(error);
}

export async function prepareQuoteVariant(id: string, position: number | null, size: string, color: string, price: string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const { data, error } = await supabase.rpc('admin_prepare_quote_variant', {
    p_quote_id: id, p_position: position, p_size: size, p_color: color.trim(), p_unit_price: moneyInput(price),
  });
  fail(error);
  return data as { sku: string; mode: 'stock' | 'made_to_order' };
}
