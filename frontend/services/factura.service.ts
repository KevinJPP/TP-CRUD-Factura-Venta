import {
    ArticuloDTO, ClienteDTO, ClienteRequestDTO, CondicionIvaDTO, FacturaBorradorDTO, FacturaComprobanteDTO,
    FacturaFiltrosDTO, FacturaReporteDTO, FacturaRequestDTO, ListaPrecioDTO, PaginaDTO, PuntoVentaDTO, TipoMonedaDTO
} from '../models/factura.dto.js';

export class FacturaService {
    private readonly baseUrl = 'http://localhost:8080/api';

    private async request<T>(path: string, init?: RequestInit): Promise<T> {
        let res: Response;
        try {
            res = await fetch(`${this.baseUrl}${path}`, init);
        } catch {
            throw new Error('No se pudo conectar con el servidor (¿está corriendo en el puerto 8080?).');
        }
        if (!res.ok) {
            let detalle = '';
            try { detalle = (await res.json()).message ?? ''; } catch { /* sin cuerpo JSON */ }
            throw new Error(detalle || `El servidor respondió ${res.status} ${res.statusText}`.trim());
        }
        return res.status === 204 ? (undefined as T) : res.json();
    }

    private json(method: string, body: unknown): RequestInit {
        return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    }

    obtenerFacturas(filtros: FacturaFiltrosDTO = {}): Promise<PaginaDTO<FacturaReporteDTO> | FacturaReporteDTO[]> {
        const params = new URLSearchParams();
        Object.entries(filtros).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
        });
        const qs = params.toString();
        return this.request(`/facturas${qs ? `?${qs}` : ''}`);
    }

    obtenerComprobante(id: number): Promise<FacturaComprobanteDTO> {
        return this.request(`/facturas/${id}`);
    }

    obtenerBorrador(id: number): Promise<FacturaBorradorDTO> {
        return this.request(`/facturas/${id}/borrador`);
    }

    informarAfip(id: number): Promise<FacturaReporteDTO> {
        return this.request(`/facturas/${id}/informar-afip`, { method: 'POST' });
    }

    obtenerArticulos(listaPrecioId?: number): Promise<ArticuloDTO[]> {
        const qs = listaPrecioId ? `?listaPrecioId=${encodeURIComponent(String(listaPrecioId))}` : '';
        return this.request(`/listas-precios-articulos/catalogo${qs}`);
    }

    obtenerListasPreciosArticulos(listaPrecioId?: number): Promise<any[]> {
        const qs = listaPrecioId ? `?listaPrecioId=${encodeURIComponent(String(listaPrecioId))}` : '';
        return this.request(`/listas-precios-articulos${qs}`);
    }

    crearListaPrecioArticulo(item: any): Promise<any> {
        return this.request('/listas-precios-articulos', this.json('POST', item));
    }

    actualizarListaPrecioArticulo(id: number, item: any): Promise<any> {
        return this.request(`/listas-precios-articulos/${id}`, this.json('PUT', item));
    }

    eliminarListaPrecioArticulo(id: number): Promise<void> {
        return this.request(`/listas-precios-articulos/${id}`, { method: 'DELETE' });
    }

    obtenerClientes(q?: string, listaPrecioId?: number): Promise<ClienteDTO[]> {
        const params = new URLSearchParams();
        if (q && q.trim()) params.append('q', q.trim());
        if (listaPrecioId !== undefined && listaPrecioId !== null) {
            params.append('listaPrecioId', String(listaPrecioId));
        }
        const qs = params.toString();
        return this.request(`/clientes${qs ? `?${qs}` : ''}`);
    }

    crearCliente(cliente: ClienteRequestDTO): Promise<ClienteDTO> {
        return this.request('/clientes', this.json('POST', cliente));
    }

    obtenerCondicionesIva(): Promise<CondicionIvaDTO[]> {
        return this.request('/condiciones-iva');
    }

    crearCondicionIva(denominacion: string): Promise<CondicionIvaDTO> {
        return this.request('/condiciones-iva', this.json('POST', { denominacion }));
    }

    obtenerPuntosVenta(): Promise<PuntoVentaDTO[]> {
        return this.request('/puntos-venta');
    }

    obtenerTiposMoneda(): Promise<TipoMonedaDTO[]> {
        return this.request('/tipos-moneda');
    }

    obtenerListasPrecios(): Promise<ListaPrecioDTO[]> {
        return this.request('/listas-precios');
    }

    crearFactura(factura: FacturaRequestDTO): Promise<FacturaReporteDTO> {
        return this.request('/facturas', this.json('POST', factura));
    }

    actualizarFactura(id: number, factura: FacturaRequestDTO): Promise<FacturaReporteDTO> {
        return this.request(`/facturas/${id}`, this.json('PUT', factura));
    }

    actualizarEstado(id: number, estado: string): Promise<FacturaReporteDTO> {
        return this.actualizarFactura(id, { estado });
    }

    eliminarFactura(id: number): Promise<void> {
        return this.request(`/facturas/${id}`, { method: 'DELETE' });
    }
}
