package com.tp.facturacionapi.repositorio;

import com.tp.facturacionapi.modelo.CondicionIva;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CondicionIvaRepositorio extends JpaRepository<CondicionIva, Long> {
}
