package com.tp.facturacionapi.modelo;

import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.SuperBuilder;

@Entity
@Table(name = "clientes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@SuperBuilder
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class Cliente extends EntityId {

    @Column(nullable = false)
    private String denominacion;

    private String cuit;

    private String domicilio;

    private String email;

    private String telefono;

    private String localidad;

    private String provincia;

    @Column(name = "codigo_postal")
    private String codigoPostal;

    @Column(length = 500)
    private String observaciones;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "condicion_iva_id")
    private CondicionIva condicionIva;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "lista_precio_id")
    private ListaPrecio listaPrecio;
}
