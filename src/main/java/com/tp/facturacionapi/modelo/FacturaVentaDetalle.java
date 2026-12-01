package com.tp.facturacionapi.modelo;

import jakarta.persistence.*;

@Entity
@Table(name = "factura_venta_detalle")
public class FacturaVentaDetalle {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // De acá sale el artículo y el precio. El detalle guarda además una copia del precio
    // al momento de facturar, para que un cambio posterior de la lista no altere facturas viejas.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "lista_precio_articulo_id")
    private ListaPrecioArticulo listaPrecioArticulo;

    private Double cantidad;
    private Double precioUnitario;

    @ManyToOne
    @JoinColumn(name = "factura_venta_id")
    private FacturaVenta facturaVenta;

    public FacturaVentaDetalle() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public ListaPrecioArticulo getListaPrecioArticulo() {
        return listaPrecioArticulo;
    }

    public void setListaPrecioArticulo(ListaPrecioArticulo listaPrecioArticulo) {
        this.listaPrecioArticulo = listaPrecioArticulo;
    }

    /** El artículo se obtiene siempre a través de la lista de precios. */
    public Articulo getArticulo() {
        return listaPrecioArticulo != null ? listaPrecioArticulo.getArticulo() : null;
    }

    public Double getCantidad() {
        return cantidad;
    }

    public void setCantidad(Double cantidad) {
        this.cantidad = cantidad;
    }

    public Double getPrecioUnitario() {
        return precioUnitario;
    }

    public void setPrecioUnitario(Double precioUnitario) {
        this.precioUnitario = precioUnitario;
    }

    public FacturaVenta getFacturaVenta() {
        return facturaVenta;
    }

    public void setFacturaVenta(FacturaVenta facturaVenta) {
        this.facturaVenta = facturaVenta;
    }
}