package com.tp.facturacionapi.modelo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class FacturaBorradorDTO {

    private Long id;
    private LocalDateTime fechaEmision;
    private Long clienteId;
    private String clienteDenominacion;
    private String clienteCuit;
    private Long condicionIvaId;
    private Long puntoVentaId;
    private Long tipoMonedaId;
    private Double cotizacion;
    private List<Item> items;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Item {
        private Long listaPrecioArticuloId;
        private Long articuloId;
        private String codigo;
        private String denominacion;
        private Double cantidad;
        private Double precioUnitario;
    }
}
