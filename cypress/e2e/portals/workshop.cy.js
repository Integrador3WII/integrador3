import { button, email, field, fitsViewport, given, logIn, rpc, staffEmail, stubLogin, then, when } from '../../support/portal-fixtures.js';

const orderId = '77777777-7777-4777-8777-777777777777';
const taskId = '88888888-8888-4888-8888-888888888888';

function openWorkshop(address = staffEmail) {
  stubLogin(address);
  cy.visit(Cypress.expose('workshopUrl'));
  logIn(address);
  cy.wait('@staff_work_orders');
}

function fixture(status = 'confirmed', taskStatus = 'pending', canUpdate = true) {
  const task = {
    id: taskId, name: 'Polera de algodón', priority: 3, size: 'M',
    color: 'Azul', quantity: 2, notes: null, status: taskStatus, can_update: canUpdate,
  };
  const order = { id: orderId, order_number: 'ORD-000123', status, tasks: [task], latest_quality: null };
  rpc('staff_work_orders', request => request.reply({
    statusCode: 200, body: order.status === 'delivered' ? [] : [order],
  }));
  return { order, task };
}

describe('Taller · producción, control de calidad y entrega', () => {
  it('TF-CP-201 completa tareas y el servidor rechaza la aprobación por un operario', () => {
    given('un pedido confirmado con una tarea pendiente');
    const { order, task } = fixture();
    const states = [];
    rpc('transition_order_status', request => {
      expect(request.body.p_order_id).to.equal(orderId);
      order.status = request.body.p_new_status;
      states.push(order.status);
      request.reply({ statusCode: 200, body: null });
    });
    rpc('staff_update_production_task', request => {
      expect(request.body.p_task_id).to.equal(taskId);
      task.status = request.body.p_status;
      request.reply({ statusCode: 200, body: null });
    });
    rpc('staff_record_quality', request => {
      expect(request.body).to.deep.include({
        p_order_id: orderId, p_result: 'approved',
        p_checklist: { medidas: true, acabados: true, personalizacion: true },
      });
      request.reply({ statusCode: 403, body: { code: '42501', message: 'Solo Administración puede decidir' } });
    });
    openWorkshop();
    when('el operario inicia producción y completa la tarea');
    button(/^Iniciar producción$/).click();
    button(/^Enviar a calidad$/).should('be.disabled');
    button(/^Iniciar tarea$/).click();
    cy.wait('@staff_update_production_task').its('request.body.p_status').should('eq', 'in_progress');
    button(/^Completar tarea$/).click();
    cy.wait('@staff_update_production_task').its('request.body.p_status').should('eq', 'completed');
    button(/^Enviar a calidad$/).click();
    cy.get('input[type=checkbox]').should('have.length', 3).check();
    button(/^Registrar control$/).click();
    cy.wait('@staff_record_quality');
    then('se muestra la restricción y no se entrega el pedido');
    cy.contains('[role=alert]', 'Tu cuenta no tiene permiso').should('be.visible');
    cy.contains('button', /^Marcar como entregado$/).should('not.exist');
    cy.then(() => expect(states).to.deep.equal(['in_production', 'quality_check']));
  });

  it('TF-CP-202 impide al operario decidir correcciones de calidad', () => {
    given('hay un pedido en control de calidad');
    const { order, task } = fixture('quality_check', 'completed');
    rpc('staff_record_quality', request => {
      expect(request.body).to.include({
        p_order_id: orderId, p_result: 'rework', p_notes: 'Corregir costuras.', p_rework_task_id: taskId,
      });
      request.reply({ statusCode: 403, body: { code: '42501', message: 'Solo Administración puede decidir' } });
    });
    openWorkshop();
    when('el operario devuelve el pedido e indica el motivo');
    field(/Resultado/).select('rework');
    field(/Observaciones/).type('Corregir costuras.');
    button(/^Registrar control$/).click();
    cy.wait('@staff_record_quality');
    then('se informa la restricción y no se reabre la tarea');
    cy.contains('[role=alert]', 'Tu cuenta no tiene permiso').should('be.visible');
    cy.then(() => { expect(order.status).to.equal('quality_check'); expect(task.status).to.equal('completed'); });
  });

  it('TF-CP-203 conserva la cola protegida cuando el servidor niega el acceso', () => {
    given('la cuenta es de cliente y la API deniega el acceso a la cola');
    cy.intercept({ method: 'POST', pathname: '/rest/v1/rpc/staff_work_orders' }, {
      statusCode: 403, body: { code: '42501', message: 'Acceso restringido a Taller' },
    }).as('staff_work_orders');
    when('el cliente entra al portal de Taller');
    openWorkshop(email);
    then('se informa la restricción sin mostrar datos ni acciones del pedido');
    cy.contains('[role=alert]', 'Tu cuenta no tiene permiso para esta operación.').should('be.visible');
    cy.contains('button', /^Iniciar producción$/).should('not.exist');
    cy.contains('h2', /^ORD-/).should('not.exist');
  });

  it('TF-CP-204 presenta la tarea ajena sin acciones de edición en móvil', () => {
    given('un operario consulta en móvil una tarea asignada a otra persona');
    cy.viewport(390, 844);
    fixture('in_production', 'assigned', false);
    when('abre la cola de trabajo');
    openWorkshop();
    then('la asignación es visible sin controles de edición ni desbordamiento');
    cy.contains('Asignada a otra persona').should('be.visible');
    cy.contains('button', /^Iniciar tarea$/).should('not.exist');
    button(/^Enviar a calidad$/).should('be.disabled');
    fitsViewport();
  });

  it('TF-CP-205 bloquea la aprobación mientras falten controles obligatorios', () => {
    given('un pedido se encuentra en control de calidad');
    const { order } = fixture('quality_check', 'completed');
    rpc('staff_record_quality', req => {
      expect(req.body.p_checklist).to.deep.equal({ medidas: true, acabados: true, personalizacion: true });
      req.reply({ statusCode: 403, body: { code: '42501', message: 'Solo Administración puede decidir' } });
    });
    openWorkshop();
    when('el operario intenta aprobar con una verificación pendiente');
    cy.get('input[type=checkbox]').first().check();
    button(/^Registrar control$/).click();
    cy.get('input[type=checkbox]:invalid').should('have.length', 2);
    cy.get('@staff_record_quality.all').should('have.length', 0);
    then('la solicitud completa recibe la restricción del servidor');
    cy.get('input[type=checkbox]').check();
    button(/^Registrar control$/).click();
    cy.wait('@staff_record_quality').its('request.body.p_result').should('eq', 'approved');
    cy.contains('[role=alert]', 'Tu cuenta no tiene permiso').should('be.visible');
    cy.then(() => expect(order.status).to.equal('quality_check'));
  });

  it('TF-CP-206 pagina la cola de Taller conservando el tamaño y el desplazamiento', () => {
    given('la cola incluye veintiún pedidos con datos de prueba');
    const orders = Array.from({ length: 21 }, (_, index) => ({
      id: `work-${index + 1}`, order_number: `ORD-${1001 + index}`,
      status: 'confirmed', tasks: [], latest_quality: null,
    }));
    rpc('staff_work_orders', req => {
      const offset = req.body.p_offset;
      expect([0, 20]).to.include(offset);
      req.reply({ statusCode: 200, body: orders.slice(offset, offset + 20) });
    });
    openWorkshop();
    button(/^Anterior$/).should('be.disabled');
    when('el operario consulta la segunda página');
    button(/^Siguiente$/).click();
    cy.wait('@staff_work_orders').its('request.body.p_offset').should('eq', 20);
    then('se muestra el pedido restante y se puede volver a la primera página');
    cy.contains('h2', 'ORD-1021').should('be.visible');
    cy.contains('h2', 'ORD-1001').should('not.exist');
    button(/^Siguiente$/).should('be.disabled');
    button(/^Anterior$/).click();
    cy.wait('@staff_work_orders').its('request.body.p_offset').should('eq', 0);
    cy.contains('h2', 'ORD-1001').should('be.visible');
  });

  it('TF-CP-207 localiza un pedido por código QR/manual sin mutar estado y rechaza códigos inválidos', () => {
    given('el operario busca un pedido operativo mediante el lector o ingreso manual');
    const { order } = fixture('in_production', 'assigned', true);
    rpc('staff_order_by_number', req => {
      expect(req.body.p_order_number).to.equal(order.order_number);
      req.reply({ statusCode: 200, body: order });
    });
    openWorkshop();
    when('abre el buscador e ingresa un código inválido y luego el código del pedido');
    button(/^Escanear pedido$/).click();
    cy.get('dialog').within(() => {
      cy.get('input[type="text"]').type('https://malicioso.test');
      button(/^Buscar pedido$/).click();
    });
    cy.contains('[role="alert"]', 'inválido').should('be.visible');
    cy.get('dialog').within(() => {
      cy.get('input[type="text"]').clear().type(`TF1:ORD:${order.order_number}`);
      button(/^Buscar pedido$/).click();
    });
    cy.wait('@staff_order_by_number');
    then('muestra el detalle del pedido localizado y permite volver a la cola');
    cy.contains('Pedido ORD-000123 localizado.').should('be.visible');
    cy.contains('h2', order.order_number).should('be.visible');
    button(/^Volver a la cola$/).click();
  });

  it('TF-CP-208 consulta avisos operativos, marca leído y abre el pedido autorizado', () => {
    given('el operario tiene un aviso operativo no leído');
    const { order } = fixture('in_production', 'assigned', true);
    let readAt = null;
    rpc('staff_notifications', req => req.reply({
      statusCode: 200,
      body: {
        items: [{
          id: 'notif-1', type: 'production', title: 'Tarea asignada',
          message: `Tienes una tarea en ${order.order_number}.`,
          order_id: order.id, order_number: order.order_number,
          read_at: readAt, created_at: '2026-12-04T14:00:00Z',
        }],
        unread_count: readAt ? 0 : 1,
        has_more: false,
      },
    }));
    rpc('staff_mark_notification_read', req => {
      expect(req.body.p_notification_id).to.equal('notif-1');
      readAt = '2026-12-04T15:00:00Z';
      req.reply({ statusCode: 200, body: 0 });
    });
    rpc('staff_order_by_number', order);
    openWorkshop();
    when('abre la bandeja de avisos y marca el aviso como leído');
    button(/^Avisos$/).click();
    cy.wait('@staff_notifications');
    cy.contains('Avisos (1)').should('be.visible');
    cy.contains('Tienes una tarea en ORD-000123.').should('be.visible');
    button(/^Marcar leído$/).click();
    cy.wait('@staff_mark_notification_read');
    then('el contador baja a cero y el enlace abre el pedido autorizado');
    cy.contains('button', /^Avisos$/).should('be.visible');
    button(/^Ver pedido ORD-000123$/).click();
    cy.wait('@staff_order_by_number');
    cy.contains('h2', order.order_number).should('be.visible');
  });
});
