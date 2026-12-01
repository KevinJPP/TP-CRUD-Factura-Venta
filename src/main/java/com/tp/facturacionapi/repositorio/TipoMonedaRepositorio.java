package com.tp.facturacionapi.repositorio;

import com.tp.facturacionapi.modelo.TipoMoneda;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TipoMonedaRepositorio extends JpaRepository<TipoMoneda, Long> {
}
