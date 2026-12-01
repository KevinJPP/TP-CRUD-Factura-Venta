export class FacturaService {
    constructor() {
        this.baseUrl = 'http://localhost:8080/api';
    }
    async request(path, init) {
        let res;
        try {
            res = await fetch(`${this.baseUrl}${path}`, init);
        }
        catch {
            throw new Error('No se pudo conectar con el servidor (¿está corriendo en el puerto 8080?).');
        }
        if (!res.ok) {
            let detalle = '';
            try {
                detalle = (await res.json()).message ?? '';
            }
            catch { /* sin cuerpo JSON */ }
            throw new Error(detalle || `El servidor respondió ${res.status} ${res.statusText}`.trim());
        }
        return res.status === 204 ? undefined : res.json();
    }
    json(method, body) {
        return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    }
    obtenerFacturas(filtros = {}) {
        const params = new URLSearchParams();
        Object.entries(filtros).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== '')
                params.append(k, String(v));
        });
        const qs = params.toString();
        return this.request(`/facturas${qs ? `?${qs}` : ''}`);
    }
    obtenerComprobante(id) {
        return this.request(`/facturas/${id}`);
    }
    obtenerBorrador(id) {
        return this.request(`/facturas/${id}/borrador`);
    }
    informarAfip(id) {
        return this.request(`/facturas/${id}/informar-afip`, { method: 'POST' });
    }
    obtenerArticulos(listaPrecioId) {
        const qs = listaPrecioId ? `?listaPrecioId=${encodeURIComponent(String(listaPrecioId))}` : '';
        return this.request(`/listas-precios-articulos/catalogo${qs}`);
    }
    obtenerListasPreciosArticulos(listaPrecioId) {
        const qs = listaPrecioId ? `?listaPrecioId=${encodeURIComponent(String(listaPrecioId))}` : '';
        return this.request(`/listas-precios-articulos${qs}`);
    }
    crearListaPrecioArticulo(item) {
        return this.request('/listas-precios-articulos', this.json('POST', item));
    }
    actualizarListaPrecioArticulo(id, item) {
        return this.request(`/listas-precios-articulos/${id}`, this.json('PUT', item));
    }
    eliminarListaPrecioArticulo(id) {
        return this.request(`/listas-precios-articulos/${id}`, { method: 'DELETE' });
    }
    obtenerClientes(q, listaPrecioId) {
        const params = new URLSearchParams();
        if (q && q.trim())
            params.append('q', q.trim());
        if (listaPrecioId !== undefined && listaPrecioId !== null) {
            params.append('listaPrecioId', String(listaPrecioId));
        }
        const qs = params.toString();
        return this.request(`/clientes${qs ? `?${qs}` : ''}`);
    }
    crearCliente(cliente) {
        return this.request('/clientes', this.json('POST', cliente));
    }
    obtenerCondicionesIva() {
        return this.request('/condiciones-iva');
    }
    crearCondicionIva(denominacion) {
        return this.request('/condiciones-iva', this.json('POST', { denominacion }));
    }
    obtenerPuntosVenta() {
        return this.request('/puntos-venta');
    }
    obtenerTiposMoneda() {
        return this.request('/tipos-moneda');
    }
    obtenerListasPrecios() {
        return this.request('/listas-precios');
    }
    crearFactura(factura) {
        return this.request('/facturas', this.json('POST', factura));
    }
    actualizarFactura(id, factura) {
        return this.request(`/facturas/${id}`, this.json('PUT', factura));
    }
    actualizarEstado(id, estado) {
        return this.actualizarFactura(id, { estado });
    }
    eliminarFactura(id) {
        return this.request(`/facturas/${id}`, { method: 'DELETE' });
    }
}
