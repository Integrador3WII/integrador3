// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within, act } from '@testing-library/react';
import { useSyncExternalStore } from 'react';

const state = vi.hoisted(()=>({ user:null as null | {user:{id:string;email:string}}, listeners:new Set<()=>void>(), sent:vi.fn() }));
vi.mock('@textilflow/shared/portal',()=>({
  usePortalSession:()=>useSyncExternalStore(cb=>{state.listeners.add(cb);return ()=>state.listeners.delete(cb);},()=>state.user),
  PortalAuth:()=> <button onClick={()=>{state.user={user:{id:'client',email:'client@example.test'}};state.listeners.forEach(cb=>cb());}}>Entrar</button>,
  portalDb:{
    storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:'/polera.png'}})})},
    from:(table:string)=>({select:()=>({in:()=>{
      if(table==='quote_product_requests')return Promise.resolve({data:[],error:null});
      if(table!=='quote_batches')throw Error(table);
      const {p_request_id,p_lines}=state.sent.mock.lastCall![0];
      const [line]=p_lines;
      return {order:async()=>({data:[{quote_id:p_request_id,product_name:'Polera Boxy',sizes:line.sizes,color:line.color,design:line.design}],error:null})};
    }})})
  },
  portalRpc:async(name:string,args:unknown)=>{
    if(name==='customer_request_bulk_quote')return state.sent(args);
    if(name==='customer_activity')return {quotes:[{id:state.sent.mock.lastCall![0].p_request_id,quote_number:'COT-25',status:'submitted',items:[],total:null}],orders:[]};
    if(name==='customer_profile')return {address:null};
    throw Error(name);
  },
  orderLabels:{}
}));
vi.mock('../src/catalog',()=>({loadCatalog:async()=>[{key:'polera',name:'Polera Boxy',category:'Poleras',description:null,
  image_path:'polera.png', min_quantity:1,max_quantity:100,allows_customization:true,variants:[]}]}));
vi.mock('@textilflow/shared/garment',async original=>({...await original<object>(),
  loadGarment:async()=>({width:3,height:3,data:new Uint8ClampedArray(Array.from({length:9},(_,i)=>i===4?[120,20,20,255]:[255,255,255,255]).flat())})}));

it('configura tallas y color como invitado, restaura su borrador y envía una vez al autenticarse',async()=>{
  const stored=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>stored.get(key)??null,setItem:(key:string,value:string)=>stored.set(key,value)});
  document.body.innerHTML='<div id="root"></div>';
  HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  HTMLDialogElement.prototype.close=function(){this.open=false;};
  Element.prototype.scrollIntoView=vi.fn();window.scrollTo=vi.fn();
  const paint=vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(()=>({putImageData:paint}) as never);
  vi.stubGlobal('ImageData',class { constructor(public data:Uint8ClampedArray,public width:number,public height:number){} });
  window.history.replaceState(null,'','#catalog-title');
  await act(async()=>{await import('../src/main');});
  fireEvent.click(screen.getByRole('button',{name:'Activar modo oscuro'}));
  expect(document.documentElement.dataset.clientTheme).toBe('dark');
  expect(stored.get('textilflow-client-theme')).toBe('dark');
  fireEvent.click(screen.getByRole('button',{name:'Activar modo claro'}));
  expect(document.documentElement.dataset.clientTheme).toBe('light');
  const send=screen.getByRole('button',{name:'Solicitar cotización'}) as HTMLButtonElement;
  expect(send.disabled).toBe(true);
  fireEvent.click(await screen.findByRole('button',{name:'Cotizar prenda'}));
  const modal=within(screen.getByRole('dialog',{name:'Configurar prenda'}));
  fireEvent.change(modal.getByLabelText('Cantidad talla M',{exact:true}),{target:{value:'10'}});
  fireEvent.change(modal.getByLabelText('Cantidad talla L',{exact:true}),{target:{value:'15'}});
  fireEvent.change(modal.getByLabelText('Selector de color'),{target:{value:'#345678'}});
  await waitFor(()=>expect(paint).toHaveBeenCalled());
  const result=paint.mock.calls.at(-1)![0].data;
  expect([...result.slice(0,4)]).toEqual([255,255,255,255]);
  expect([...result.slice(16,20)]).toEqual([52,86,120,255]);
  fireEvent.click(modal.getByRole('button',{name:'Agregar a mi selección'}));
  fireEvent.change(screen.getByLabelText('Detalles de personalización'),{target:{value:'Bordado del equipo'}});
  const {readDraft}=await import('../src/bulkDraft');
  await screen.findByText('10 M · 15 L');
  const draft=readDraft();
  expect(draft.batches[0].sizes).toEqual({M:10,L:15});
  expect(draft.batches[0].design?.color).toBe('#345678');
  expect(draft.notes).toBe('Bordado del equipo');
  fireEvent.click(screen.getByRole('button',{name:'Editar',exact:true}));
  expect((within(screen.getByRole('dialog')).getByLabelText('Cantidad talla M',{exact:true}) as HTMLInputElement).value).toBe('10');
  fireEvent.click(screen.getByRole('button',{name:'Cerrar ventana'}));
  expect(state.sent).not.toHaveBeenCalled();
  fireEvent.click(send);
  expect(screen.getByRole('dialog',{name:'Enviar tu cotización'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Entrar'}));
  await screen.findByRole('heading',{name:'Mis cotizaciones y pedidos'});
  await screen.findByRole('heading',{name:'COT-25'});
  await screen.findByRole('img',{name:'Prenda personalizada en #345678'});
  expect(screen.getByText('10 M · 15 L · #345678')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Actualizar actividad'}));
  await waitFor(()=>expect((screen.getByRole('button',{name:'Actualizar actividad'}) as HTMLButtonElement).disabled).toBe(false));
  expect(state.sent).toHaveBeenCalledTimes(1);
  expect(state.sent.mock.calls[0][0]).toMatchObject({p_request_id:draft.id,p_notes:draft.notes,p_lines:[{product_id:'polera',sizes:{M:10,L:15},color:'#345678'}]});
  expect(readDraft().batches).toEqual([]);
}, 20000);
