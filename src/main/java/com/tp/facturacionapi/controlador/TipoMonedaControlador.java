package com.tp.facturacionapi.controlador;

import com.tp.facturacionapi.modelo.TipoMoneda;
import com.tp.facturacionapi.repositorio.TipoMonedaRepositorio;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tipos-moneda")
@CrossOrigin(origins = "*")
public class TipoMonedaControlador {

    @Autowired
    private TipoMonedaRepositorio tipoMonedaRepositorio;

    @GetMapping
    public List<TipoMoneda> listar() {
        return tipoMonedaRepositorio.findAll(Sort.by("id"));
    }
}
