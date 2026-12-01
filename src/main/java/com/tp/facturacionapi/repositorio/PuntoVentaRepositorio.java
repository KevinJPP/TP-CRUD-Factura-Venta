package com.tp.facturacionapi.repositorio;

import com.tp.facturacionapi.modelo.PuntoVenta;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface PuntoVentaRepositorio extends JpaRepository<PuntoVenta, Long> {
}
