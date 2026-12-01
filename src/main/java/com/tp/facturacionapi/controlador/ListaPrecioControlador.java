package com.tp.facturacionapi.controlador;

import com.tp.facturacionapi.modelo.ListaPrecio;
import com.tp.facturacionapi.repositorio.ListaPrecioRepositorio;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/listas-precios")
@CrossOrigin(origins = "*")
public class ListaPrecioControlador {

    @Autowired
    private ListaPrecioRepositorio listaPrecioRepositorio;

    @GetMapping
    public List<ListaPrecio> listar() {
        return listaPrecioRepositorio.findAll();
    }
}
