package com.tp.facturacionapi.modelo;

/**
 * Ítem de una factura. El cliente solo indica QUÉ registro de lista de precios quiere y CUÁNTO:
 * el precio lo fija el servidor a partir de ListaPrecioArticulo.
 */
public class FacturaDetalleRequestDTO {
    private Long listaPrecioArticuloId;
    private Double cantidad;

    public FacturaDetalleRequestDTO() {
    }

    public FacturaDetalleRequestDTO(Long listaPrecioArticuloId, Double cantidad) {
        this.listaPrecioArticuloId = listaPrecioArticuloId;
        this.cantidad = cantidad;
    }

    public Long getListaPrecioArticuloId() {
        return listaPrecioArticuloId;
    }

    public void setListaPrecioArticuloId(Long listaPrecioArticuloId) {
        this.listaPrecioArticuloId = listaPrecioArticuloId;
    }

    public Double getCantidad() {
        return cantidad;
    }

    public void setCantidad(Double cantidad) {
        this.cantidad = cantidad;
    }
}
