export type EstadoFactura = 'EMITIDA' | 'ANULADA' | string;

// El precio NO viaja: lo fija el servidor a partir del registro de ListaPrecioArticulo.
export interface FacturaDetalleRequestDTO {
    listaPrecioArticuloId: number;
    cantidad: number;
}

export interface FacturaRequestDTO {
    fechaEmision?: string;
    estado?: EstadoFactura;
    clienteId?: number;
    puntoVentaId?: number;
    condicionIvaId?: number;
    tipoMonedaId?: number;
    cotizacion?: number;
    informarAfip?: boolean;
    detalles?: FacturaDetalleRequestDTO[];
}

export interface FacturaReporteDTO {
    id: number;
    fechaEmision: string;
    estado: EstadoFactura;
    importeTotal: number;
    clienteDenominacion: string;
}

export interface FacturaFiltrosDTO {
    fechaDesde?: string;
    fechaHasta?: string;
    estado?: string;
    montoMinimo?: number;
    id?: number | string;
    cliente?: string;
    page?: number;
    size?: number;
}

export interface ResumenFacturasDTO {
    anuladas: number;
    importeVigente: number;
}

export interface PaginaDTO<T> {
    content: T[];
    totalElements: number;
    totalPages: number;
    resumen?: ResumenFacturasDTO;
}

export interface ListaPrecioDTO {
    id: number;
    denominacion: string;
    codigo?: string;
}

export interface CondicionIvaDTO {
    id: number;
    denominacion: string;
}

export interface PuntoVentaDTO {
    id: number;
    numero: number;
    descripcion?: string;
    tipoComprobante?: 'A' | 'B' | string;
    domicilioComercial?: string;
}

export interface ClienteDTO {
    id: number;
    denominacion: string;
    cuit?: string;
    domicilio?: string;
    email?: string;
    telefono?: string;
    localidad?: string;
    provincia?: string;
    codigoPostal?: string;
    observaciones?: string;
    condicionIva?: CondicionIvaDTO | null;
    listaPrecio?: ListaPrecioDTO | null;
}

export interface ClienteRequestDTO {
    denominacion: string;
    cuit?: string;
    domicilio?: string;
    email?: string;
    telefono?: string;
    localidad?: string;
    provincia?: string;
    codigoPostal?: string;
    observaciones?: string;
    condicionIva?: { id: number } | null;
    listaPrecio?: { id: number } | null;
}

export interface ArticuloDTO {
    id: number;
    codigo: string;
    denominacion: string;
    precio: number;
    listaPrecioArticuloId: number | null;
}

export interface FacturaComprobanteItemDTO {
    articuloId: number | null;
    codigo: string | null;
    descripcion: string;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
}

export interface FacturaComprobanteDTO {
    id: number;
    numero: number;
    tipoComprobante?: 'A' | 'B' | string;
    puntoVentaNumero: number | null;
    puntoVentaDomicilio: string | null;
    fechaEmision: string | null;
    estado: EstadoFactura;
    condicionIva: string | null;
    moneda: string | null;
    cae: string | null;
    caeFechaVencimiento: string | null;
    clienteDenominacion: string | null;
    clienteCuit: string | null;
    clienteDomicilio: string | null;
    items: FacturaComprobanteItemDTO[];
    importeNeto: number;
    importeIva: number;
    importeTotal: number;
    codigoMoneda?: 'ARS' | 'USD' | string;
    cotizacion?: number | null;
    importeTotalArs?: number;
}

export interface TipoMonedaDTO {
    id: number;
    denominacion: string;
}

export interface FacturaBorradorItemDTO {
    listaPrecioArticuloId: number;
    articuloId: number;
    codigo: string;
    denominacion: string;
    cantidad: number;
    precioUnitario: number;
}

export interface FacturaBorradorDTO {
    id: number;
    fechaEmision: string | null;
    clienteId: number;
    clienteDenominacion: string | null;
    clienteCuit: string | null;
    condicionIvaId: number | null;
    puntoVentaId: number | null;
    tipoMonedaId: number | null;
    cotizacion: number | null;
    items: FacturaBorradorItemDTO[];
}
