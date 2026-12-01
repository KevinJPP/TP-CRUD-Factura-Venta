package com.tp.facturacionapi.controlador;

import com.tp.facturacionapi.modelo.Cliente;
import com.tp.facturacionapi.repositorio.ClienteRepositorio;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/clientes")
@CrossOrigin(origins = "*")
public class ClienteControlador {

    @Autowired
    private ClienteRepositorio clienteRepositorio;

    @GetMapping
    public List<Cliente> listarClientes(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Long listaPrecioId) {
        List<Cliente> todos = clienteRepositorio.findAll();
        return todos.stream()
                .filter(c -> listaPrecioId == null ||
                        (c.getListaPrecio() != null && listaPrecioId.equals(c.getListaPrecio().getId())))
                .filter(c -> {
                    if (q == null || q.isBlank()) return true;
                    String filtro = q.trim().toLowerCase();
                    String denom = c.getDenominacion() != null ? c.getDenominacion().toLowerCase() : "";
                    String cuit = c.getCuit() != null ? c.getCuit().toLowerCase() : "";
                    String cuitDigitos = cuit.replaceAll("\\D", "");
                    String filtroDigitos = filtro.replaceAll("\\D", "");
                    String lista = (c.getListaPrecio() != null && c.getListaPrecio().getDenominacion() != null)
                            ? c.getListaPrecio().getDenominacion().toLowerCase() : "";
                    return denom.contains(filtro) || cuit.contains(filtro) || lista.contains(filtro)
                            || (!filtroDigitos.isEmpty() && cuitDigitos.contains(filtroDigitos));
                })
                .toList();
    }

    @PostMapping
    public Cliente guardarCliente(@RequestBody Cliente cliente) {
        return clienteRepositorio.save(cliente);
    }
}
