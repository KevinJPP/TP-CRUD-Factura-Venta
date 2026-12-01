package com.tp.facturacionapi.modelo;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ArticuloDTO {
    private Long id;
    private String codigo;
    private String denominacion;
    private double precio;
    // Registro de ListaPrecioArticulo del que sale el precio; es lo que se manda al facturar.
    private Long listaPrecioArticuloId;
}
