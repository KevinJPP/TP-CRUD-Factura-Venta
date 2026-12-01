package com.tp.facturacionapi.modelo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.*;

@Entity
@Table(name = "listas_precios")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class ListaPrecio extends AuditoriaApp {

    public static final String COD_MAYORISTA = "LP-MAYORISTA";
    public static final String COD_ESPECIALES = "LP-ESPECIALES";

    @Column(nullable = false)
    private String codigo;

    @Column(nullable = false)
    private String denominacion;

}