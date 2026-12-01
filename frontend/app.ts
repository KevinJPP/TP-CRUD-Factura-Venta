import { FacturaService } from './services/factura.service.js';
import {
    ArticuloDTO, ClienteDTO, FacturaRequestDTO, CondicionIvaDTO, FacturaComprobanteDTO,
    FacturaFiltrosDTO, FacturaReporteDTO, ListaPrecioDTO, PuntoVentaDTO, ResumenFacturasDTO, TipoMonedaDTO
} from './models/factura.dto.js';

const IVA = 0.21;

// Muestra un CUIT/CUIL como XX-XXXXXXXX-X (si no tiene 11 digitos lo deja como esta).
function formatearCuit(valor?: string | null): string {
    if (!valor) return '';
    const d = valor.replace(/\D/g, '');
    if (d.length !== 11) return valor;
    return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
}

// Mascara mientras se escribe: 20123 -> 20-123, 201234567 -> 20-1234567, etc.
function mascaraCuit(valor: string): string {
    const d = valor.replace(/\D/g, '').slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 10) return `${d.slice(0, 2)}-${d.slice(2)}`;
    return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
}
const service = new FacturaService();
const moneda = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

// Ítem del carrito en pantalla. Al guardar solo viajan listaPrecioArticuloId y cantidad;
// precioUnitario es de referencia para mostrar los totales (el precio real lo fija el servidor).
interface ItemCarrito {
    listaPrecioArticuloId: number;
    articuloId: number;
    codigo: string;
    denominacion: string;
    cantidad: number;
    precioUnitario: number;
}

let items: ItemCarrito[] = [];
let catalogo: ArticuloDTO[] = [];
let listasPrecios: ListaPrecioDTO[] = [];
let tiposMoneda: TipoMonedaDTO[] = [];
let puntosVenta: PuntoVentaDTO[] = [];
let condicionesIva: CondicionIvaDTO[] = [];
let clientesCombo: ClienteDTO[] = [];
let clienteSel: ClienteDTO | null = null;
let itemActivoCombo = -1;
const cantidadesModal = new Map<number, number>();
let facturas: FacturaReporteDTO[] = [];
const POR_PAGINA = 10;
let pagina = 1;
let modoServidor = false;
let totalFacturas = 0;
let totalPaginas = 1;
let resumen: ResumenFacturasDTO | null = null;
let timerBusqueda: number | undefined;
let borradorEditandoId: number | null = null;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function esc(s: unknown): string {
    return String(s ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function toast(msg: string, tipo: 'exito' | 'error' | '' = '') {
    const el = document.createElement('div');
    el.className = `toast ${tipo}`;
    el.textContent = msg;
    $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

const msgError = (e: unknown) => (e instanceof Error ? e.message : 'Error inesperado');

function leerFiltros(): FacturaFiltrosDTO {
    const desde = $<HTMLInputElement>('fDesde').value;
    const hasta = $<HTMLInputElement>('fHasta').value;
    const monto = $<HTMLInputElement>('fMonto').value;
    return {
        fechaDesde: desde ? `${desde}T00:00:00` : undefined,
        fechaHasta: hasta ? `${hasta}T23:59:59` : undefined,
        estado: $<HTMLSelectElement>('fEstado').value || undefined,
        montoMinimo: monto ? parseFloat(monto) : undefined,
        id: $<HTMLInputElement>('fId').value.trim() || undefined,
        cliente: $<HTMLInputElement>('fCliente').value.trim() || undefined,
    };
}

function filaMensaje(texto: string) {
    $('tablaFacturasBody').innerHTML = `<tr><td colspan="6" class="vacio">${esc(texto)}</td></tr>`;
}

function filtrarLocal(): FacturaReporteDTO[] {
    const id = $<HTMLInputElement>('fId').value.trim();
    const cliente = $<HTMLInputElement>('fCliente').value.trim().toLowerCase();
    return facturas.filter(f =>
        (!id || String(f.id) === id) &&
        (!cliente || (f.clienteDenominacion ?? '').toLowerCase().includes(cliente)));
}

function renderResumen(lista: FacturaReporteDTO[]) {
    if (modoServidor) {
        $('statCantidad').textContent = String(totalFacturas);
        $('statAnuladas').textContent = resumen ? String(resumen.anuladas) : '—';
        $('statTotal').textContent = resumen ? moneda.format(resumen.importeVigente) : '—';
        return;
    }
    const vigentes = lista.filter(f => f.estado !== 'ANULADA');
    $('statCantidad').textContent = String(lista.length);
    $('statAnuladas').textContent = String(lista.length - vigentes.length);
    $('statTotal').textContent = moneda.format(vigentes.reduce((a, f) => a + f.importeTotal, 0));
}

function numerosDePagina(actual: number, total: number): (number | '…')[] {
    if (total <= 7) return Array.from({ length: total }, (_, k) => k + 1);
    const set = new Set([1, total, actual - 1, actual, actual + 1].filter(n => n >= 1 && n <= total));
    const orden = [...set].sort((a, b) => a - b);
    const res: (number | '…')[] = [];
    orden.forEach((n, k) => { if (k > 0 && n - orden[k - 1] > 1) res.push('…'); res.push(n); });
    return res;
}

function renderPaginacion(total: number, totalPaginas: number) {
    const cont = $('paginacion');
    if (total === 0) { cont.innerHTML = ''; return; }
    const desde = (pagina - 1) * POR_PAGINA + 1;
    const hasta = Math.min(pagina * POR_PAGINA, total);
    const botones = totalPaginas > 1 ? `<div class="pags">
        <button class="btn sm pag" data-pag="${pagina - 1}" ${pagina === 1 ? 'disabled' : ''}>‹ Anterior</button>
        ${numerosDePagina(pagina, totalPaginas).map(n => n === '…'
            ? '<span class="muted">…</span>'
            : `<button class="btn sm pag" data-pag="${n}" ${n === pagina ? 'aria-current="page"' : ''}>${n}</button>`).join('')}
        <button class="btn sm pag" data-pag="${pagina + 1}" ${pagina === totalPaginas ? 'disabled' : ''}>Siguiente ›</button>
    </div>` : '';
    cont.innerHTML = `<span class="info">Mostrando ${desde}–${hasta} de ${total}</span>${botones}`;
}

function renderFacturas() {
    let visibles: FacturaReporteDTO[];
    if (modoServidor) {
        renderResumen(facturas);
        visibles = facturas;
    } else {
        const lista = filtrarLocal();
        totalFacturas = lista.length;
        totalPaginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
        pagina = Math.min(Math.max(1, pagina), totalPaginas);
        renderResumen(lista);
        visibles = lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
    }
    renderPaginacion(totalFacturas, totalPaginas);
    if (visibles.length === 0) return filaMensaje('No hay comprobantes para los filtros elegidos.');

    $('tablaFacturasBody').innerHTML = visibles.map(f => {
        const anulada = f.estado === 'ANULADA';
        const fecha = f.fechaEmision ? new Date(f.fechaEmision).toLocaleDateString('es-AR') : 'N/D';
        return `<tr>
            <td>#${f.id}</td>
            <td>${fecha}</td>
            <td>${esc(f.clienteDenominacion)}</td>
            <td><span class="pill ${anulada ? 'bad' : 'ok'}">${esc(f.estado)}</span></td>
            <td class="num">${moneda.format(f.importeTotal)}</td>
            <td class="num acciones-fila">
                <button class="btn sm" data-ver="${f.id}">Ver</button>
                <button class="btn sm" data-imprimir="${f.id}" title="Imprimir o guardar como PDF">PDF</button>
                <button class="btn sm danger" data-anular="${f.id}" ${anulada ? 'disabled' : ''}>Anular</button>
            </td>
        </tr>`;
    }).join('');
}

async function cargarFacturas(resetPagina = true) {
    if (resetPagina) pagina = 1;
    filaMensaje('Cargando…');
    try {
        const resp = await service.obtenerFacturas({ ...leerFiltros(), page: pagina - 1, size: POR_PAGINA });
        if (Array.isArray(resp)) {
            modoServidor = false;
            facturas = resp;
            resumen = null;
        } else {
            modoServidor = true;
            facturas = resp.content;
            totalFacturas = resp.totalElements;
            totalPaginas = Math.max(1, resp.totalPages);
            resumen = resp.resumen ?? null;
            if (pagina > totalPaginas) { pagina = totalPaginas; return cargarFacturas(false); }
        }
        renderFacturas();
        marcarApi(true);
    } catch (e) {
        facturas = [];
        modoServidor = false;
        renderResumen([]);
        renderPaginacion(0, 1);
        filaMensaje('No se pudo cargar el listado.');
        marcarApi(false);
        toast(msgError(e), 'error');
    }
}

function marcarApi(ok: boolean) {
    const el = $('estadoApi');
    el.textContent = ok ? 'API conectada' : 'API sin conexión';
    el.className = `pill ${ok ? 'ok' : 'bad'}`;
}

async function anularFactura(id: number) {
    if (!confirm(`¿Anular la factura #${id}? Esta acción cambia su estado a ANULADA.`)) return;
    try {
        await service.eliminarFactura(id);
        toast(`Factura #${id} anulada.`, 'exito');
        await cargarFacturas(false);
    } catch (e) {
        toast(msgError(e), 'error');
    }
}

let comprobanteActual: FacturaComprobanteDTO | null = null;
let focoPrevio: HTMLElement | null = null;

const pad = (n: number | null | undefined, largo: number) => String(n ?? 0).padStart(largo, '0');
const fechaAR = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleDateString('es-AR') : 'N/D';
const numeroComprobante = (c: FacturaComprobanteDTO) => `${pad(c.puntoVentaNumero ?? 1, 4)}-${pad(c.id, 8)}`;

function htmlComprobante(c: FacturaComprobanteDTO): string {
    const anulada = c.estado === 'ANULADA';
    const letra = c.tipoComprobante === 'A' ? 'A' : 'B';
    const discriminaIva = letra === 'A';
    const filas = c.items.length
        ? c.items.map(it => `<tr>
            <td>${esc(it.codigo ?? it.articuloId ?? '')}</td>
            <td class="desc">${esc(it.descripcion)}</td>
            <td class="num">${it.cantidad.toLocaleString('es-AR')}</td>
            <td class="num">${fmtComprobante(it.precioUnitario, c)}</td>
            <td class="num">${fmtComprobante(it.subtotal, c)}</td>
        </tr>`).join('')
        : '<tr><td colspan="5" class="vacio">El comprobante no tiene ítems.</td></tr>';

    return `
    ${anulada ? '<div class="sello-anulada" aria-hidden="true">ANULADA</div>' : ''}
    <header class="cp-cabecera">
        <div class="cp-emisor">
            <strong class="cp-razon">Módulo de Facturación</strong>
            ${c.puntoVentaDomicilio ? `<span>${esc(c.puntoVentaDomicilio)}</span>` : ''}
        </div>
        <div class="cp-letra" aria-label="Tipo de comprobante">${letra}</div>
        <div class="cp-datos">
            <strong>FACTURA</strong>
            <span>N.º ${numeroComprobante(c)}</span>
            <span>Fecha: ${fechaAR(c.fechaEmision)}</span>
            <span class="pill ${anulada ? 'bad' : 'ok'}">${esc(c.estado)}</span>
        </div>
    </header>

    <section class="cp-cliente">
        <div><span>Cliente</span><strong>${esc(c.clienteDenominacion ?? 'N/D')}</strong></div>
        <div><span>CUIT</span><strong>${esc(formatearCuit(c.clienteCuit) || '—')}</strong></div>
        <div><span>Domicilio</span><strong>${esc(c.clienteDomicilio || '—')}</strong></div>
        <div><span>Condición IVA</span><strong>${esc(c.condicionIva || '—')}</strong></div>
        <div><span>Moneda</span><strong>${esc(c.moneda || 'ARS')}</strong></div>
        ${c.codigoMoneda === 'USD' && c.cotizacion ? `<div><span>Cotización dólar</span><strong>${moneda.format(c.cotizacion)}</strong></div>` : ''}
    </section>

    <table class="cp-items">
        <thead><tr><th>Código</th><th>Descripción</th><th class="num">Cant.</th><th class="num">P. unitario</th><th class="num">Subtotal</th></tr></thead>
        <tbody>${filas}</tbody>
    </table>

    <dl class="totales cp-totales">
        <div><dt>${discriminaIva ? 'Neto gravado' : 'Subtotal'}</dt><dd>${fmtComprobante(c.importeNeto, c)}</dd></div>
        ${discriminaIva ? `<div><dt>IVA 21%</dt><dd>${fmtComprobante(c.importeIva, c)}</dd></div>` : ''}
        <div class="total"><dt>Total</dt><dd>${fmtComprobante(c.importeTotal, c)}</dd></div>
        ${c.codigoMoneda === 'USD' && c.importeTotalArs != null ? `<div><dt>Equivalente en pesos</dt><dd>${moneda.format(c.importeTotalArs)}</dd></div>` : ''}
    </dl>

    <footer class="cp-pie">
        ${c.cae
            ? `CAE: ${esc(c.cae)} — Vto. CAE: ${fechaAR(c.caeFechaVencimiento)}`
            : 'Comprobante sin CAE — documento no válido como factura fiscal.'}
    </footer>`;
}

function cerrarComprobante() {
    $('modalComprobante').hidden = true;
    document.body.classList.remove('modal-abierto');
    comprobanteActual = null;
    focoPrevio?.focus();
}

async function abrirComprobante(id: number, imprimir = false) {
    focoPrevio = document.activeElement as HTMLElement | null;
    const cont = $('comprobanteContenido');
    cont.innerHTML = '<p class="muted">Cargando comprobante…</p>';
    $<HTMLButtonElement>('btnImprimir').disabled = true;
    $('modalComprobante').hidden = false;
    document.body.classList.add('modal-abierto');
    $<HTMLButtonElement>('btnCerrarComprobante').focus();

    try {
        comprobanteActual = await service.obtenerComprobante(id);
        cont.innerHTML = htmlComprobante(comprobanteActual);
        $('tituloComprobante').textContent = `Factura N.º ${numeroComprobante(comprobanteActual)}`;
        $<HTMLButtonElement>('btnImprimir').disabled = false;
        if (imprimir) imprimirComprobante();
    } catch (e) {
        cont.innerHTML = `<p class="vacio">No se pudo cargar el comprobante #${id}.</p>`;
        toast(msgError(e), 'error');
    }
}

function imprimirComprobante() {
    if (!comprobanteActual) return;
    const tituloOriginal = document.title;
    document.title = `Factura-${numeroComprobante(comprobanteActual)}`;
    window.addEventListener('afterprint', () => { document.title = tituloOriginal; }, { once: true });
    window.print();
}

// Las 4 condiciones frente al IVA principales. Si falta alguna en la base, se crea desde acá.
const CONDICIONES_IVA_BASE = [
    { clave: 'responsable inscripto', nombre: 'IVA Responsable Inscripto' },
    { clave: 'monotribut', nombre: 'Responsable Monotributo' },
    { clave: 'exento', nombre: 'IVA Sujeto Exento' },
    { clave: 'consumidor final', nombre: 'Consumidor Final' },
];

async function asegurarCondicionesIva(actuales: CondicionIvaDTO[]): Promise<CondicionIvaDTO[]> {
    const lista = [...actuales];
    for (const base of CONDICIONES_IVA_BASE) {
        if (lista.some(ci => ci.denominacion?.toLowerCase().includes(base.clave))) continue;
        try { lista.push(await service.crearCondicionIva(base.nombre)); } catch { /* se reintenta en la próxima carga */ }
    }
    // Orden fijo: primero las 4 base (en ese orden) y después cualquier otra que exista.
    const rank = (ci: CondicionIvaDTO) => {
        const i = CONDICIONES_IVA_BASE.findIndex(b => ci.denominacion?.toLowerCase().includes(b.clave));
        return i === -1 ? 99 : i;
    };
    return lista.sort((a, b) => rank(a) - rank(b));
}

async function cargarParametros() {
    const selPv = $<HTMLSelectElement>('puntoVentaId');
    const selIva = $<HTMLSelectElement>('condicionIvaId');
    const selNuevaLista = $<HTMLSelectElement>('nListaPrecioId');

    try {
        [puntosVenta, condicionesIva, listasPrecios] = await Promise.all([
            service.obtenerPuntosVenta(),
            service.obtenerCondicionesIva(),
            service.obtenerListasPrecios(),
        ]);
        condicionesIva = await asegurarCondicionesIva(condicionesIva);

        selPv.innerHTML = puntosVenta.length
            ? puntosVenta.map(pv => {
                const detalle = pv.descripcion || pv.domicilioComercial || '';
                return `<option value="${pv.id}">${esc(String(pv.numero).padStart(4, '0'))}${detalle ? ' – ' + esc(detalle) : ''}</option>`;
            }).join('')
            : '<option value="">Sin puntos de venta</option>';

        actualizarTipo();

        $<HTMLSelectElement>('nCondicionIvaId').innerHTML = '<option value="">Sin especificar</option>' +
            condicionesIva.map(ci => `<option value="${ci.id}">${esc(ci.denominacion)}</option>`).join('');

        const optsLista = listasPrecios.filter(lp => !["LP-LACTEOS", "LP-BEBIDAS"].includes(lp.codigo ?? "")).map(lp => `<option value="${lp.id}">${esc(lp.denominacion)}</option>`).join('');
        selNuevaLista.innerHTML = '<option value="">Sin lista</option>' + optsLista;
        try {
            tiposMoneda = await service.obtenerTiposMoneda();
            poblarSelectMoneda();
        } catch { /* si falla, queda la opción "Pesos" por defecto */ }
        marcarApi(true);
    } catch (e) {
        selPv.innerHTML = '<option value="">Error al cargar puntos de venta</option>';
        selIva.innerHTML = '<option value="">Error al cargar</option>';
        marcarApi(false);
        toast(msgError(e), 'error');
    }
}

// El tipo de comprobante (A/B) lo decide el servidor según la condición de IVA; se replica acá solo para mostrarlo.
const letraComprobante = (ci: CondicionIvaDTO) =>
    /responsable|monotributo/i.test(ci.denominacion) ? 'A' : 'B';

// "Tipo": queda deshabilitado hasta elegir un cliente y entonces ofrece las condiciones de IVA.
function actualizarTipo() {
    const sel = $<HTMLSelectElement>('condicionIvaId');
    if (!clienteSel) {
        sel.innerHTML = '<option value="">Elegí un cliente</option>';
        sel.disabled = true;
        return;
    }
    sel.innerHTML = condicionesIva.length
        ? condicionesIva.map(ci => `<option value="${ci.id}">${letraComprobante(ci)} – ${esc(ci.denominacion)}</option>`).join('')
        : '<option value="">Sin condiciones IVA</option>';
    if (clienteSel.condicionIva) sel.value = String(clienteSel.condicionIva.id);
    sel.disabled = false;
}

function seleccionarCliente(c: ClienteDTO | null) {
    clienteSel = c;
    $<HTMLInputElement>('clienteId').value = c ? String(c.id) : '';
    $<HTMLInputElement>('clienteElegido').value = c
        ? [c.denominacion, formatearCuit(c.cuit)].filter(Boolean).join(' · ') : '';
    $('btnQuitarCliente').hidden = !c;
    $('btnElegirCliente').textContent = c ? 'Cambiar cliente' : 'Elegir cliente';
    actualizarTipo();
}

// ---------- Ventana: elegir cliente ----------
function abrirDlgClientes() {
    const dlg = $<HTMLDialogElement>('dlgClientes');
    $<HTMLInputElement>('buscarCliente').value = '';
    if (!dlg.open) dlg.showModal();
    cargarClientes();
    $('buscarCliente').focus();
}

function cerrarDlgClientes() {
    const dlg = $<HTMLDialogElement>('dlgClientes');
    if (dlg.open) dlg.close();
}

function renderClientes(mensaje?: string) {
    const ul = $('listaClientes');
    itemActivoCombo = -1;
    if (mensaje || clientesCombo.length === 0) {
        ul.innerHTML = `<li class="vacio">${esc(mensaje ?? 'No se encontraron clientes.')}</li>`;
        return;
    }
    ul.innerHTML = clientesCombo.map(c => {
        const detalle = [formatearCuit(c.cuit), c.condicionIva?.denominacion, c.listaPrecio?.denominacion].filter(Boolean).map(esc).join(' · ');
        return `<li role="option" tabindex="0" data-cli="${c.id}">${esc(c.denominacion)}${detalle ? `<small>${detalle}</small>` : ''}</li>`;
    }).join('');
}

async function cargarClientes() {
    const q = $<HTMLInputElement>('buscarCliente').value.trim() || undefined;
    try {
        clientesCombo = await service.obtenerClientes(q);
        renderClientes();
        marcarApi(true);
    } catch (e) {
        clientesCombo = [];
        renderClientes('No se pudieron cargar los clientes.');
        marcarApi(false);
        toast(msgError(e), 'error');
    }
}

function elegirClienteDeLista(li: HTMLElement | null) {
    if (!li) return;
    const c = clientesCombo.find(x => x.id === Number(li.dataset.cli));
    if (!c) return;
    seleccionarCliente(c);
    cerrarDlgClientes();
}

// ---------- Ventana: nuevo cliente ----------
const CAMPOS_NUEVO_CLIENTE = [
    'nDenominacion', 'nCuit', 'nCondicionIvaId', 'nEmail', 'nTelefono', 'nDomicilio',
    'nLocalidad', 'nProvincia', 'nCodigoPostal', 'nListaPrecioId', 'nObservaciones',
];

function abrirDlgNuevoCliente() {
    CAMPOS_NUEVO_CLIENTE.forEach(id => {
        const el = $<HTMLInputElement | HTMLSelectElement>(id);
        el.value = '';
        el.classList.remove('invalido');
    });
    const dlg = $<HTMLDialogElement>('dlgNuevoCliente');
    if (!dlg.open) dlg.showModal();
    $('nDenominacion').focus();
}

function cerrarDlgNuevoCliente() {
    const dlg = $<HTMLDialogElement>('dlgNuevoCliente');
    if (dlg.open) dlg.close();
}

// Valida CUIT/CUIL (11 digitos, con o sin guiones) con su digito verificador.
function cuitValido(valor: string): boolean {
    const d = valor.replace(/\D/g, '');
    if (d.length !== 11) return false;
    const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
    const suma = pesos.reduce((acc, p, i) => acc + p * Number(d[i]), 0);
    let dv = 11 - (suma % 11);
    if (dv === 11) dv = 0;
    if (dv === 10) return false;
    return dv === Number(d[10]);
}

async function guardarCliente(e?: Event) {
    e?.preventDefault();
    const val = (id: string) => $<HTMLInputElement | HTMLSelectElement>(id).value.trim();
    const marcar = (id: string, mal: boolean) => $(id).classList.toggle('invalido', mal);

    const denominacion = val('nDenominacion');
    const cuit = val('nCuit');
    const email = val('nEmail');
    marcar('nDenominacion', !denominacion);
    if (!denominacion) { $('nDenominacion').focus(); return toast('La denominación del cliente es obligatoria.', 'error'); }
    // El CUIT/CUIL debe tener 11 digitos; si el digito verificador no coincide solo se advierte.
    const cuitDigitos = cuit.replace(/\D/g, '');
    const cuitMal = !!cuit && cuitDigitos.length !== 11;
    marcar('nCuit', cuitMal);
    if (cuitMal) { $('nCuit').focus(); return toast('El CUIT/CUIL debe tener 11 dígitos.', 'error'); }
    if (cuit && !cuitValido(cuit)) toast('Aviso: el dígito verificador del CUIT/CUIL no coincide. Se guarda igual.');
    const emailMal = !!email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    marcar('nEmail', emailMal);
    if (emailMal) { $('nEmail').focus(); return toast('El email no tiene un formato válido.', 'error'); }

    const ivaVal = val('nCondicionIvaId');
    const listaVal = val('nListaPrecioId');
    const btn = $<HTMLButtonElement>('btnGuardarCliente');
    btn.disabled = true;
    try {
        const c = await service.crearCliente({
            denominacion,
            cuit: cuit ? formatearCuit(cuit) : undefined,
            email: email || undefined,
            telefono: val('nTelefono') || undefined,
            domicilio: val('nDomicilio') || undefined,
            localidad: val('nLocalidad') || undefined,
            provincia: val('nProvincia') || undefined,
            codigoPostal: val('nCodigoPostal') || undefined,
            observaciones: val('nObservaciones') || undefined,
            condicionIva: ivaVal ? { id: Number(ivaVal) } : null,
            listaPrecio: listaVal ? { id: Number(listaVal) } : null,
        });
        seleccionarCliente(c);
        cerrarDlgNuevoCliente();
        cerrarDlgClientes();
        toast(`Cliente "${c.denominacion}" creado y seleccionado.`, 'exito');
    } catch (err) {
        toast(msgError(err), 'error');
    } finally {
        btn.disabled = false;
    }
}

function mostrarVista(vista: 'nueva' | 'lista' | 'borradores') {
    $('vistaNueva').hidden = vista !== 'nueva';
    $('vistaLista').hidden = vista !== 'lista';
    $('vistaBorradores').hidden = vista !== 'borradores';
    document.querySelectorAll<HTMLElement>('.tab').forEach(t =>
        t.setAttribute('aria-selected', String(t.dataset.vista === vista)));
    if (vista === 'lista') cargarFacturas();
    if (vista === 'borradores') cargarBorradores();
}


const monedaUsd = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD' });

function esDolarSeleccionado(): boolean {
    const sel = document.getElementById('tipoMonedaId') as HTMLSelectElement | null;
    const texto = (sel?.selectedOptions[0]?.textContent ?? '').toLowerCase();
    return /d[oó]lar|usd/.test(texto);
}

function getCotizacion(): number {
    const v = parseFloat($<HTMLInputElement>('cotizacion').value);
    return v > 0 ? v : 0;
}

// Los precios de la lista están en pesos. Si la moneda elegida es dólar y ya se ingresó la
// cotización, el monto se convierte (pesos / cotización); si no, se muestra en pesos.
function fmt(montoPesos: number): string {
    const cot = getCotizacion();
    return esDolarSeleccionado() && cot > 0 ? monedaUsd.format(montoPesos / cot) : moneda.format(montoPesos);
}

// Formatea un importe de un comprobante ya guardado (el backend lo devuelve en su moneda).
function fmtComprobante(monto: number, c: FacturaComprobanteDTO): string {
    return (c.codigoMoneda === 'USD' ? monedaUsd : moneda).format(monto);
}

function refrescarMontos() {
    renderItems();
    renderCatalogo();
}

function actualizarMoneda() {
    const dolar = esDolarSeleccionado();
    $('cotizacionWrap').hidden = !dolar;
    if (!dolar) $<HTMLInputElement>('cotizacion').value = '';
    refrescarMontos();
}

function poblarSelectMoneda() {
    if (tiposMoneda.length === 0) return;
    const sel = $<HTMLSelectElement>('tipoMonedaId');
    const actual = sel.value;
    sel.innerHTML = tiposMoneda.map(m => `<option value="${m.id}">${esc(m.denominacion)}</option>`).join('');
    if (actual && [...sel.options].some(o => o.value === actual)) sel.value = actual;
}

function renderItems() {
    $('sinItems').hidden = items.length > 0;
    $('tablaDetalles').hidden = items.length === 0;
    document.querySelector('#tablaDetalles tbody')!.innerHTML = items.map((it, i) => `<tr data-i="${i}">
        <td class="nombre-art" data-nombre></td>
        <td>${esc(it.codigo)}</td>
        <td><input type="number" data-campo="cantidad" min="1" step="1" value="${it.cantidad}" required></td>
        <td>${fmt(it.precioUnitario)}</td>
        <td class="num" data-subtotal></td>
        <td class="num"><button type="button" class="btn sm danger" data-quitar title="Quitar ítem" aria-label="Quitar ítem">✕</button></td>
    </tr>`).join('');
    actualizarTotales();
}

function actualizarTotales() {
    let neto = 0;
    document.querySelectorAll<HTMLElement>('#tablaDetalles tbody tr').forEach(tr => {
        const it = items[Number(tr.dataset.i)];
        const sub = (it.cantidad || 0) * (it.precioUnitario || 0);
        neto += sub;
        tr.querySelector('[data-subtotal]')!.textContent = fmt(sub);
        const celdaNombre = tr.querySelector<HTMLElement>('[data-nombre]')!;
        celdaNombre.textContent = it.denominacion || '—';
        celdaNombre.classList.toggle('sin', !it.denominacion);
    });
    $('totTotal').textContent = fmt(neto * (1 + IVA));
    renderResumenCarrito(neto);
}

function getListaCatalogoId(): number | undefined {
    const sel = document.getElementById('listaCatalogoId') as HTMLSelectElement | null;
    if (sel && sel.value) return Number(sel.value);
    return undefined;
}
function poblarSelectListaCatalogo() {
    const sel = document.getElementById('listaCatalogoId') as HTMLSelectElement | null;
    if (!sel) return;
    const actual = sel.value;
    sel.innerHTML = '<option value="">Todas las listas</option>' +
        listasPrecios.filter(lp => ["LP-LACTEOS", "LP-BEBIDAS", "LP-MAYORISTA", "LP-ESPECIALES"].includes(lp.codigo ?? "")).map(lp => `<option value="${lp.id}">${esc(lp.denominacion)}</option>`).join('');
    if (actual && [...sel.options].some(o => o.value === actual)) {
        sel.value = actual;
    }
    if (!sel.dataset.boundChange) {
        sel.dataset.boundChange = '1';
        sel.addEventListener('change', async () => {
            $('listaArticulos').innerHTML = '<li class="vacio" style="padding:24px 20px">Cargando artículos…</li>';
            await cargarCatalogo();
            renderCatalogo();
        
            sincronizarBotonListaCompleta();
        });
    }
}
async function cargarCatalogo(): Promise<boolean> {
    try {
        catalogo = await service.obtenerArticulos(getListaCatalogoId());
        marcarApi(true);
        return true;
    } catch (e) {
        catalogo = [];
        toast(msgError(e), 'error');
        return false;
    }
}

function renderResumenCarrito(neto?: number) {
    const el = document.getElementById('resumenCarrito');
    if (!el) return;
    const unidades = items.reduce((a, it) => a + (it.cantidad || 0), 0);
    const subtotal = neto ?? items.reduce((a, it) => a + (it.cantidad || 0) * (it.precioUnitario || 0), 0);
    el.innerHTML = items.length === 0
        ? 'Carrito vacío'
        : `<strong>${items.length}</strong> artículo${items.length === 1 ? '' : 's'} · ${unidades} u. · Neto <strong>${fmt(subtotal)}</strong>`;
}

function totalFila(art: ArticuloDTO, cantidad: number): string {
    return `${cantidad} u. = ${fmt(art.precio * cantidad)}`;
}

function actualizarTotalFila(li: HTMLElement, art: ArticuloDTO, cantidad: number) {
    li.querySelector('[data-total]')!.textContent = totalFila(art, cantidad);
}

function renderCatalogo() {
    const q = $<HTMLInputElement>('buscarArticulo').value.trim().toLowerCase();
    const lista = catalogo.filter(a =>
        !q || a.denominacion.toLowerCase().includes(q) || (a.codigo ?? '').toLowerCase().includes(q));

    if (lista.length === 0) {
        $('listaArticulos').innerHTML = `<li class="vacio" style="padding:24px 20px">${
            catalogo.length === 0 ? 'No hay artículos cargados.' : 'Ningún artículo coincide con la búsqueda.'}</li>`;
        return;
    }
    $('listaArticulos').innerHTML = lista.map(a => {
        const cant = cantidadesModal.get(a.id) ?? 1;
        const enCarrito = items.find(it => it.listaPrecioArticuloId === a.listaPrecioArticuloId)?.cantidad ?? 0;
        return `<li class="art" data-art="${a.id}">
            <div class="art-info">
                <div class="art-nombre" title="${esc(a.denominacion)}">${esc(a.denominacion)}</div>
                <div class="art-cod">${esc(a.codigo)}${enCarrito ? ` · <span class="en-carrito">en carrito: ${enCarrito}</span>` : ''}</div>
            </div>
            <div class="art-precio">
                <div>${fmt(a.precio)}</div>
                <div class="art-total" data-total>${totalFila(a, cant)}</div>
            </div>
            <div class="stepper">
                <button type="button" class="btn sm" data-menos aria-label="Menos">−</button>
                <input type="number" data-cant min="1" step="1" value="${cant}" aria-label="Cantidad de ${esc(a.denominacion)}">
                <button type="button" class="btn sm" data-mas aria-label="Más">+</button>
            </div>
            <button type="button" class="btn sm primary" data-agregar>Agregar</button>
        </li>`;
    }).join('');
}

function sincronizarBotonListaCompleta() {
    const btn = document.getElementById('btnAgregarListaCompleta') as HTMLButtonElement | null;
    const sel = document.getElementById('listaCatalogoId') as HTMLSelectElement | null;
    if (!btn || !sel) return;
    const tieneLista = Boolean(sel.value);
    btn.disabled = !tieneLista;
    const nombre = tieneLista ? sel.options[sel.selectedIndex]?.textContent?.trim() : '';
    btn.textContent = tieneLista ? `+ Agregar ${nombre} completa` : '+ Agregar lista completa';
}
function agregarListaCompleta() {
    const sel = document.getElementById('listaCatalogoId') as HTMLSelectElement | null;
    if (!sel || !sel.value) {
        toast('Elegí una lista (por ejemplo Lácteos o Bebidas) para agregarla completa.', 'error');
        return;
    }
    if (!Array.isArray(catalogo) || catalogo.length === 0) {
        toast('Esta lista no tiene artículos cargados.', 'error');
        return;
    }
    const nombreLista = sel.options[sel.selectedIndex]?.textContent?.trim() || 'lista';
    for (const art of catalogo) {
        if (art.listaPrecioArticuloId == null) continue;
        const cant = cantidadesModal.get(art.id) ?? 1;
        const existente = items.find(it => it.listaPrecioArticuloId === art.listaPrecioArticuloId);
        if (existente) {
            existente.cantidad += cant;
            existente.precioUnitario = art.precio;
        } else {
            items.push(itemDesdeArticulo(art, cant));
        }
        cantidadesModal.set(art.id, 1);
    }
    renderItems();
    renderCatalogo();
    renderResumenCarrito();
    toast(`Se agregó la lista "${nombreLista}" completa (${catalogo.length} artículos).`, 'exito');
}
function itemDesdeArticulo(art: ArticuloDTO, cantidad: number): ItemCarrito {
    return {
        listaPrecioArticuloId: art.listaPrecioArticuloId as number,
        articuloId: art.id,
        codigo: art.codigo,
        denominacion: art.denominacion,
        cantidad,
        precioUnitario: art.precio,
    };
}

function agregarAlCarrito(art: ArticuloDTO, cantidad: number) {
    if (art.listaPrecioArticuloId == null) {
        toast(`"${art.denominacion}" no tiene precio en ninguna lista, no se puede facturar.`, 'error');
        return;
    }
    const existente = items.find(it => it.listaPrecioArticuloId === art.listaPrecioArticuloId);
    if (existente) existente.cantidad += cantidad;
    else items.push(itemDesdeArticulo(art, cantidad));
    cantidadesModal.set(art.id, 1);
    renderItems();
    renderCatalogo();
    toast(`${cantidad} × ${art.denominacion} agregado al carrito.`, 'exito');
}

async function abrirCatalogo() {
    poblarSelectListaCatalogo();
    sincronizarBotonListaCompleta();
    const dlg = $<HTMLDialogElement>('dlgCatalogo');
    $<HTMLInputElement>('buscarArticulo').value = '';
    cantidadesModal.clear();
    dlg.showModal();
    $('listaArticulos').innerHTML = '<li class="vacio" style="padding:24px 20px">Cargando artículos…</li>';
    await cargarCatalogo();
    actualizarTotales();
    renderCatalogo();
    renderResumenCarrito();
    $<HTMLInputElement>('buscarArticulo').focus();
}

function hoyLocal(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function limpiarFormulario() {
    items = [];
    borradorEditandoId = null;
    $<HTMLFormElement>('formFactura').reset();
    actualizarMoneda();
    seleccionarCliente(null);
    $<HTMLInputElement>('fechaEmision').value = hoyLocal();
    renderItems();
    actualizarBotonesEdicion();
}

function actualizarBotonesEdicion() {
    const editando = borradorEditandoId !== null;
    $('btnBorrador').textContent = editando ? 'Guardar cambios del borrador' : 'Guardar borrador';
    $('btnCancelarEdicion').hidden = !editando;
}

// informar=true: guarda y pide el CAE a ARCA. informar=false: guarda como borrador sin tocar ARCA.
async function guardarFactura(informar: boolean) {
    if (!clienteSel) return toast('Elegí un cliente.', 'error');
    const fecha = $<HTMLInputElement>('fechaEmision').value;
    if (!fecha) return toast('Indicá la fecha de emisión.', 'error');
    if (items.length === 0) return toast('Agregá al menos un ítem.', 'error');

    const dolar = esDolarSeleccionado();
    if (dolar && getCotizacion() <= 0) {
        $<HTMLInputElement>('cotizacion').focus();
        return toast('Ingresá la cotización del dólar.', 'error');
    }

    const pvVal = $<HTMLSelectElement>('puntoVentaId').value;
    const ivaVal = $<HTMLSelectElement>('condicionIvaId').value;
    const payload: FacturaRequestDTO = {
        clienteId: clienteSel.id,
        puntoVentaId: pvVal ? Number(pvVal) : undefined,
        condicionIvaId: ivaVal ? Number(ivaVal) : undefined,
        tipoMonedaId: Number($<HTMLSelectElement>('tipoMonedaId').value) || 1,
        cotizacion: dolar ? getCotizacion() : undefined,
        fechaEmision: `${fecha}T00:00:00`,
        informarAfip: informar,
        detalles: items.map(it => ({ listaPrecioArticuloId: it.listaPrecioArticuloId, cantidad: it.cantidad })),
    };

    const botones = [$<HTMLButtonElement>('btnGuardar'), $<HTMLButtonElement>('btnBorrador')];
    botones.forEach(b => b.disabled = true);
    try {
        let f;
        if (borradorEditandoId !== null) {
            const id = borradorEditandoId;
            f = await service.actualizarFactura(id, { ...payload, estado: 'BORRADOR' });
            if (informar) f = await service.informarAfip(id);
        } else {
            f = await service.crearFactura(payload);
        }
        toast(informar
            ? `Factura #${f.id} informada a ARCA por ${fmt(f.importeTotal)}.`
            : `Borrador #${f.id} guardado. Lo encontrás en "Borradores".`, 'exito');
        limpiarFormulario();
        cargarFacturas();
    } catch (err) {
        toast(msgError(err), 'error');
    } finally {
        botones.forEach(b => b.disabled = false);
    }
}

// ---------- Borradores ----------
async function cargarBorradores() {
    const tbody = $('tablaBorradoresBody');
    tbody.innerHTML = '<tr><td colspan="5" class="vacio">Cargando…</td></tr>';
    try {
        const resp = await service.obtenerFacturas({ estado: 'BORRADOR', page: 0, size: 100 });
        const lista = Array.isArray(resp) ? resp.filter(f => f.estado === 'BORRADOR') : resp.content;
        tbody.innerHTML = lista.length ? lista.map(f => `<tr>
            <td>#${f.id}</td>
            <td>${f.fechaEmision ? new Date(f.fechaEmision).toLocaleDateString('es-AR') : 'N/D'}</td>
            <td>${esc(f.clienteDenominacion)}</td>
            <td class="num">${moneda.format(f.importeTotal)}</td>
            <td class="num acciones-fila">
                <button class="btn sm" data-ver="${f.id}">Ver</button>
                <button class="btn sm" data-editar-borrador="${f.id}">Editar</button>
                <button class="btn sm primary" data-informar="${f.id}">Informar a ARCA</button>
                <button class="btn sm danger" data-borrar="${f.id}">Eliminar</button>
            </td>
        </tr>`).join('') : '<tr><td colspan="5" class="vacio">No hay borradores guardados.</td></tr>';
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="5" class="vacio">No se pudo cargar el listado.</td></tr>';
        toast(msgError(e), 'error');
    }
}

async function editarBorrador(id: number) {
    try {
        const b = await service.obtenerBorrador(id);
        limpiarFormulario();
        seleccionarCliente({ id: b.clienteId, denominacion: b.clienteDenominacion ?? '', cuit: b.clienteCuit ?? undefined });
        if (b.condicionIvaId) $<HTMLSelectElement>('condicionIvaId').value = String(b.condicionIvaId);
        if (b.puntoVentaId) $<HTMLSelectElement>('puntoVentaId').value = String(b.puntoVentaId);
        if (b.tipoMonedaId) $<HTMLSelectElement>('tipoMonedaId').value = String(b.tipoMonedaId);
        $<HTMLInputElement>('fechaEmision').value = (b.fechaEmision ?? '').slice(0, 10) || hoyLocal();
        actualizarMoneda();
        if (b.cotizacion) $<HTMLInputElement>('cotizacion').value = String(b.cotizacion);
        items = b.items.map(it => ({ ...it }));
        borradorEditandoId = b.id;
        renderItems();
        actualizarBotonesEdicion();
        mostrarVista('nueva');
        toast(`Editando el borrador #${b.id}.`, 'exito');
    } catch (e) {
        toast(msgError(e), 'error');
    }
}

async function informarBorrador(id: number) {
    if (!confirm(`¿Informar el borrador #${id} a ARCA? Se pedirá el CAE y ya no se podrá editar.`)) return;
    try {
        const f = await service.informarAfip(id);
        toast(`Borrador #${f.id} informado a ARCA.`, 'exito');
        await cargarBorradores();
    } catch (e) {
        toast(msgError(e), 'error');
    }
}

async function borrarBorrador(id: number) {
    if (!confirm(`¿Eliminar el borrador #${id}? No se puede deshacer.`)) return;
    try {
        await service.eliminarFactura(id);
        toast(`Borrador #${id} eliminado.`, 'exito');
        if (borradorEditandoId === id) limpiarFormulario();
        await cargarBorradores();
    } catch (e) {
        toast(msgError(e), 'error');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll<HTMLElement>('.tab').forEach(t =>
        t.addEventListener('click', () => mostrarVista(t.dataset.vista as 'nueva' | 'lista' | 'borradores')));

    $('formFiltros').addEventListener('submit', e => { e.preventDefault(); cargarFacturas(); });
    $('btnLimpiar').addEventListener('click', () => { $<HTMLFormElement>('formFiltros').reset(); cargarFacturas(); });
    ['fId', 'fCliente'].forEach(id => $(id).addEventListener('input', () => {
        if (!modoServidor) { pagina = 1; renderFacturas(); return; }
        clearTimeout(timerBusqueda);
        timerBusqueda = window.setTimeout(() => cargarFacturas(), 300);
    }));
    $('paginacion').addEventListener('click', e => {
        const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-pag]');
        if (!btn || btn.disabled) return;
        pagina = Number(btn.dataset.pag);
        if (modoServidor) cargarFacturas(false); else renderFacturas();
    });

    // CUIT/CUIL con guiones automáticos mientras se escribe en "Nuevo cliente"
    const inputNCuit = $<HTMLInputElement>('nCuit');
    inputNCuit.addEventListener('input', () => { inputNCuit.value = mascaraCuit(inputNCuit.value); });

    // Ventana de selección de cliente
    $('btnElegirCliente').addEventListener('click', abrirDlgClientes);
    $('clienteElegido').addEventListener('click', abrirDlgClientes);
    $('btnQuitarCliente').addEventListener('click', () => seleccionarCliente(null));
    $('btnCerrarClientes').addEventListener('click', cerrarDlgClientes);
    let timerCliente: number | undefined;
    const inputCliente = $<HTMLInputElement>('buscarCliente');
    inputCliente.addEventListener('input', () => {
        clearTimeout(timerCliente);
        timerCliente = window.setTimeout(() => cargarClientes(), 250);
    });
    inputCliente.addEventListener('keydown', e => {
        const lis = [...$('listaClientes').querySelectorAll<HTMLElement>('[data-cli]')];
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!lis.length) return;
            itemActivoCombo = (itemActivoCombo + (e.key === 'ArrowDown' ? 1 : -1) + lis.length) % lis.length;
            lis.forEach((li, i) => li.classList.toggle('activo', i === itemActivoCombo));
            lis[itemActivoCombo].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter') {
            e.preventDefault();
            elegirClienteDeLista(lis[itemActivoCombo >= 0 ? itemActivoCombo : 0] ?? null);
        }
    });
    $('listaClientes').addEventListener('click', e =>
        elegirClienteDeLista((e.target as HTMLElement).closest<HTMLElement>('[data-cli]')));
    $('listaClientes').addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            elegirClienteDeLista((e.target as HTMLElement).closest<HTMLElement>('[data-cli]'));
        }
    });
    // Clic en el fondo oscuro cierra la ventana
    ['dlgClientes', 'dlgNuevoCliente'].forEach(id => {
        const dlg = $<HTMLDialogElement>(id);
        dlg.addEventListener('mousedown', e => { if (e.target === dlg) dlg.close(); });
    });

    // Ventana de nuevo cliente
    $('btnNuevoCliente').addEventListener('click', abrirDlgNuevoCliente);
    $('btnCerrarNuevoCliente').addEventListener('click', cerrarDlgNuevoCliente);
    $('btnCancelarCliente').addEventListener('click', cerrarDlgNuevoCliente);
    $('formNuevoCliente').addEventListener('submit', guardarCliente);

    $('tablaFacturasBody').addEventListener('click', e => {
        const t = e.target as HTMLElement;
        const anular = t.closest<HTMLElement>('[data-anular]');
        const ver = t.closest<HTMLElement>('[data-ver]');
        const pdf = t.closest<HTMLElement>('[data-imprimir]');
        if (anular) anularFactura(Number(anular.dataset.anular));
        else if (ver) abrirComprobante(Number(ver.dataset.ver));
        else if (pdf) abrirComprobante(Number(pdf.dataset.imprimir), true);
    });

    $('btnImprimir').addEventListener('click', imprimirComprobante);
    $('btnCerrarComprobante').addEventListener('click', cerrarComprobante);
    $('modalComprobante').addEventListener('click', e => {
        if (e.target === e.currentTarget) cerrarComprobante();
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !$('modalComprobante').hidden) cerrarComprobante();
    });


    const tbodyItems = document.querySelector('#tablaDetalles tbody')!;
    tbodyItems.addEventListener('input', e => {
        const input = e.target as HTMLInputElement;
        const tr = input.closest<HTMLElement>('tr');
        if (!tr || input.dataset.campo !== 'cantidad') return;
        items[Number(tr.dataset.i)].cantidad = parseFloat(input.value) || 0;
        actualizarTotales();
    });
    tbodyItems.addEventListener('click', e => {
        const tr = (e.target as HTMLElement).closest<HTMLElement>('tr');
        if (tr && (e.target as HTMLElement).closest('[data-quitar]')) {
            items.splice(Number(tr.dataset.i), 1);
            renderItems();
        }
    });

    const dlg = $<HTMLDialogElement>('dlgCatalogo');
    $('btnCatalogo').addEventListener('click', abrirCatalogo);
    $('btnCerrarCatalogo').addEventListener('click', () => dlg.close());
    $('btnListoCatalogo').addEventListener('click', () => dlg.close());
    document.getElementById('btnAgregarListaCompleta')?.addEventListener('click', agregarListaCompleta);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    $('buscarArticulo').addEventListener('input', renderCatalogo);

    const lista = $('listaArticulos');
    const articuloDe = (el: HTMLElement) => {
        const li = el.closest<HTMLElement>('[data-art]');
        const art = li && catalogo.find(a => a.id === Number(li.dataset.art));
        return li && art ? { li, art } : null;
    };
    lista.addEventListener('click', e => {
        const t = e.target as HTMLElement;
        const ctx = articuloDe(t);
        if (!ctx) return;
        const input = ctx.li.querySelector<HTMLInputElement>('[data-cant]')!;
        const actual = Math.max(1, Math.floor(Number(input.value)) || 1);
        const fijar = (n: number) => {
            input.value = String(n);
            cantidadesModal.set(ctx.art.id, n);
            actualizarTotalFila(ctx.li, ctx.art, n);
        };
        if (t.closest('[data-mas]')) fijar(actual + 1);
        else if (t.closest('[data-menos]')) fijar(Math.max(1, actual - 1));
        else if (t.closest('[data-agregar]')) agregarAlCarrito(ctx.art, actual);
    });
    lista.addEventListener('input', e => {
        const input = e.target as HTMLInputElement;
        const ctx = articuloDe(input);
        if (ctx && input.matches('[data-cant]')) {
            const n = Math.max(1, Math.floor(Number(input.value)) || 1);
            cantidadesModal.set(ctx.art.id, n);
            actualizarTotalFila(ctx.li, ctx.art, n);
        }
    });

    $('formFactura').addEventListener('submit', e => { e.preventDefault(); guardarFactura(true); });
    $('btnBorrador').addEventListener('click', () => guardarFactura(false));
    $('btnCancelarEdicion').addEventListener('click', limpiarFormulario);
    $('tablaBorradoresBody').addEventListener('click', e => {
        const t = e.target as HTMLElement;
        const ver = t.closest<HTMLElement>('[data-ver]');
        const ed = t.closest<HTMLElement>('[data-editar-borrador]');
        const inf = t.closest<HTMLElement>('[data-informar]');
        const del = t.closest<HTMLElement>('[data-borrar]');
        if (ver) abrirComprobante(Number(ver.dataset.ver));
        else if (ed) editarBorrador(Number(ed.dataset.editarBorrador));
        else if (inf) informarBorrador(Number(inf.dataset.informar));
        else if (del) borrarBorrador(Number(del.dataset.borrar));
    });
    $('tipoMonedaId').addEventListener('change', actualizarMoneda);
    $('cotizacion').addEventListener('input', refrescarMontos);

    $<HTMLInputElement>('fechaEmision').value = hoyLocal();
    renderItems();
    cargarParametros().then(() => cargarClientes());
    cargarCatalogo().then(() => actualizarTotales());
});
