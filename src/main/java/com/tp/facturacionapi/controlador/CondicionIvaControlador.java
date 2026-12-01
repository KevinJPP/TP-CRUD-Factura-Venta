package com.tp.facturacionapi.controlador;

import com.tp.facturacionapi.modelo.CondicionIva;
import com.tp.facturacionapi.repositorio.CondicionIvaRepositorio;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/condiciones-iva")
@CrossOrigin(origins = "*")
public class CondicionIvaControlador {

    @Autowired
    private CondicionIvaRepositorio condicionIvaRepositorio;

    @GetMapping
    public List<CondicionIva> listar() {
        return condicionIvaRepositorio.findAll();
    }

    @PostMapping
    public CondicionIva crear(@RequestBody CondicionIva condicionIva) {
        return condicionIvaRepositorio.save(condicionIva);
    }
}