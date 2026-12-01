package com.tp.facturacionapi.controlador;

import com.tp.facturacionapi.modelo.PuntoVenta;
import com.tp.facturacionapi.repositorio.PuntoVentaRepositorio;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/puntos-venta")
@CrossOrigin(origins = "*")
public class PuntoVentaControlador {

    @Autowired
    private PuntoVentaRepositorio puntoVentaRepositorio;

    @GetMapping
    public List<PuntoVenta> listar() {
        return puntoVentaRepositorio.findAll();
    }
}
