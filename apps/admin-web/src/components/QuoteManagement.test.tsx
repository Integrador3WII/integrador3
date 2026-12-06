import { cleanup,fireEvent,render,screen } from '@testing-library/react';
import { afterEach,beforeEach,expect,it,vi } from 'vitest';
import QuoteManagement from './QuoteManagement';
import * as api from '../lib/adminQuotes';
vi.mock('./CatalogShared',async original=>({...await original<typeof import('./CatalogShared')>(),CatalogGate:({children}:{children:React.ReactNode})=>children}));
vi.mock('../lib/adminQuotes',async original=>({...await original<typeof import('../lib/adminQuotes')>(),listAdminQuotes:vi.fn(),getAdminQuote:vi.fn(),sendAdminQuote:vi.fn(),sendProductQuote:vi.fn(),sendBulkOffer:vi.fn(),convertAdminQuote:vi.fn()}));
afterEach(cleanup); beforeEach(()=>vi.resetAllMocks());
it('muestra lista vacía sin inventar solicitudes',async()=>{
  vi.mocked(api.listAdminQuotes).mockResolvedValue({rows:[],count:0});render(<QuoteManagement/>);
  expect(await screen.findByText('No hay cotizaciones para esta consulta.')).toBeInTheDocument();
});
it('envía precios, descuento, envío y vigencia de la solicitud seleccionada',async()=>{
  vi.mocked(api.listAdminQuotes).mockResolvedValue({rows:[{id:'q',quote_number:'COT-1',status:'submitted'}],count:1});
  vi.mocked(api.getAdminQuote).mockResolvedValue({address:null,linkedOrder:null,batches:[],quote:{id:'q',status:'submitted',valid_until:'2035-12-01'},items:[{id:'i',unit_price:50,quantity:2,customization_total:10,variant:{sku:'SKU'}}],productRequest:null,totals:{id:'q',total:110},history:[]});
  vi.mocked(api.sendAdminQuote).mockRejectedValue(new Error('El descuento no puede superar el subtotal'));
  render(<QuoteManagement/>);fireEvent.click(await screen.findByRole('button',{name:'Ver cotización'}));
  fireEvent.change(await screen.findByLabelText('Descuento (Bs)'),{target:{value:'200'}});
  fireEvent.click(screen.getByRole('button',{name:'Enviar oferta al cliente'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('El descuento no puede superar el subtotal');
  expect(api.sendAdminQuote).toHaveBeenCalledWith('q',{i:'50'},'200','0','2035-12-01');
});
it('convierte solo una oferta aprobada y presenta el identificador devuelto',async()=>{
  vi.mocked(api.listAdminQuotes).mockResolvedValue({rows:[{id:'q',status:'approved'}],count:1});
  vi.mocked(api.getAdminQuote).mockResolvedValue({address:null,linkedOrder:null,batches:[],quote:{id:'q',status:'approved'},items:[],productRequest:null,totals:{id:'q',total:110},history:[]});
  vi.mocked(api.convertAdminQuote).mockResolvedValue('pedido-unico');
  render(<QuoteManagement/>);fireEvent.click(await screen.findByRole('button',{name:'Ver cotización'}));
  fireEvent.click(await screen.findByRole('button',{name:'Convertir a pedido'}));
  expect(await screen.findByText(/Pedido disponible: pedido-unico/)).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Convertir a pedido'})).not.toBeInTheDocument();
});
it.each(['-1','NaN','1.234','','1e4'])('rechaza importe inválido %s',value=>expect(()=>api.moneyInput(value)).toThrow());

it('envía una oferta por producto sin depender de una variante publicada',async()=>{
  vi.mocked(api.listAdminQuotes).mockResolvedValue({rows:[{id:'q',status:'submitted'}],count:1});
  vi.mocked(api.getAdminQuote).mockResolvedValue({address:null,linkedOrder:null,batches:[],quote:{id:'q',status:'submitted'},items:[],
    productRequest:{product_name:'Polera Boxy',quantity:2,requested_size:'M',requested_color:'Negro'},
    totals:{id:'q'},history:[]});
  vi.mocked(api.sendProductQuote).mockResolvedValue();
  render(<QuoteManagement/>);
  fireEvent.click(await screen.findByRole('button',{name:'Ver cotización'}));
  fireEvent.change(await screen.findByLabelText('Precio unitario (Bs)'),{target:{value:'75'}});
  fireEvent.change(screen.getByLabelText('Válida hasta'),{target:{value:'2035-12-31'}});
  fireEvent.click(screen.getByRole('button',{name:'Enviar oferta al cliente'}));
  expect(await screen.findByText(/Oferta enviada/)).toBeInTheDocument();
  expect(api.sendProductQuote).toHaveBeenCalledWith('q','M','Negro','75','0','0','2035-12-31');
});

it('envía los precios para cada talla del pedido por volumen',async()=>{
  vi.mocked(api.listAdminQuotes).mockResolvedValue({rows:[{id:'q',status:'submitted'}],count:1});
  vi.mocked(api.getAdminQuote).mockResolvedValue({address:null,linkedOrder:null,batches:[{position:1,product_name:'Polera Boxy',sizes:{M:10,L:15},color:'#123456',design:null}],
    quote:{id:'q',status:'submitted'},items:[],productRequest:null,totals:{id:'q'},history:[]});
  render(<QuoteManagement/>);fireEvent.click(await screen.findByRole('button',{name:'Ver cotización'}));
  const prices=await screen.findAllByLabelText('Precio unitario (Bs)');
  for (const input of prices) fireEvent.change(input,{target:{value:'70'}});
  fireEvent.change(screen.getByLabelText('Válida hasta'),{target:{value:'2035-12-31'}});
  fireEvent.click(screen.getByRole('button',{name:'Enviar oferta al cliente'}));
  expect(await screen.findByText(/Oferta enviada/)).toBeInTheDocument();
  expect(api.sendBulkOffer).toHaveBeenCalledWith('q',[
    {position:1,requested:'M',size:'M',color:'#123456',price:'70'},
    {position:1,requested:'L',size:'L',color:'#123456',price:'70'}],'0','0','2035-12-31');
});
it('abre un pedido ya generado por su número y no ofrece repetir la conversión', async () => {
  const openOrder = vi.fn();
  vi.mocked(api.listAdminQuotes).mockResolvedValue({ rows: [{ id: 'q', status: 'approved' }], count: 1 });
  vi.mocked(api.getAdminQuote).mockResolvedValue({ quote: { id: 'q', status: 'approved' }, batches: [],
    address: null, linkedOrder: { id: 'pedido-unico', order_number: 'ORD-000018' },
    items: [], productRequest: null, totals: { id: 'q' }, history: [] });
  render(<QuoteManagement onOpenOrder={openOrder} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));
  expect(await screen.findByText(/Pedido disponible: ORD-000018/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Convertir a pedido' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir pedido' }));
  expect(openOrder).toHaveBeenCalledWith('pedido-unico');
});
