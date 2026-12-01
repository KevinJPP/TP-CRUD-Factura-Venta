package com.tp.facturacionapi.repositorio;

import com.tp.facturacionapi.modelo.ListaPrecioArticulo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ListaPrecioArticuloRepositorio extends JpaRepository<ListaPrecioArticulo, Long> {

    List<ListaPrecioArticulo> findAllByOrderByIdAsc();

    List<ListaPrecioArticulo> findByListaPrecioIdOrderByIdAsc(Long listaPrecioId);

    Optional<ListaPrecioArticulo> findTopByArticuloIdOrderByIdDesc(Long articuloId);
}
