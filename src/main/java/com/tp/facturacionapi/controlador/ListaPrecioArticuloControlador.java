package com.tp.facturacionapi.controlador;

import com.tp.facturacionapi.modelo.ArticuloDTO;
import com.tp.facturacionapi.modelo.ListaPrecio;
import com.tp.facturacionapi.modelo.ListaPrecioArticulo;
import com.tp.facturacionapi.repositorio.ListaPrecioArticuloRepositorio;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/listas-precios-articulos")
@CrossOrigin(origins = "*")
public class ListaPrecioArticuloControlador {

    @Autowired
    private ListaPrecioArticuloRepositorio listaPrecioArticuloRepositorio;

    @GetMapping
    public List<ListaPrecioArticulo> listar(@RequestParam(required = false) Long listaPrecioId) {
        if (listaPrecioId != null) {
            return listaPrecioArticuloRepositorio.findByListaPrecioIdOrderByIdAsc(listaPrecioId);
        }
        return listaPrecioArticuloRepositorio.findAllByOrderByIdAsc();
    }

    @GetMapping("/catalogo")
    public List<ArticuloDTO> catalogo(@RequestParam(required = false) Long listaPrecioId) {
        List<ListaPrecioArticulo> registros = (listaPrecioId != null)
                ? listaPrecioArticuloRepositorio.findByListaPrecioIdOrderByIdAsc(listaPrecioId)
                : listaPrecioArticuloRepositorio.findAllByOrderByIdAsc().stream()
                        // "Todas las listas" no mezcla Mayorista ni Precios especiales (se eligen a propósito)
                        .filter(lpa -> lpa.getListaPrecio() == null
                                || !(ListaPrecio.COD_MAYORISTA.equals(lpa.getListaPrecio().getCodigo())
                                || ListaPrecio.COD_ESPECIALES.equals(lpa.getListaPrecio().getCodigo())))
                        .toList();

        Map<Long, ArticuloDTO> vigentes = new LinkedHashMap<>();
        for (ListaPrecioArticulo lpa : registros) {
            if (lpa.getArticulo() != null) {
                vigentes.put(
                        lpa.getArticulo().getId(),
                        new ArticuloDTO(
                                lpa.getArticulo().getId(),
                                lpa.getArticulo().getCodigo(),
                                lpa.getArticulo().getDenominacion(),
                                lpa.getPrecioVenta(),
                                lpa.getId()
                        )
                );
            }
        }
        return List.copyOf(vigentes.values());
    }

    @PostMapping
    public ResponseEntity<ListaPrecioArticulo> crear(@RequestBody ListaPrecioArticulo item) {
        ListaPrecioArticulo guardado = listaPrecioArticuloRepositorio.save(item);
        return ResponseEntity.status(HttpStatus.CREATED).body(guardado);
    }

    @PutMapping("/{id}")
    public ListaPrecioArticulo actualizar(@PathVariable Long id, @RequestBody ListaPrecioArticulo datos) {
        ListaPrecioArticulo actual = listaPrecioArticuloRepositorio.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Registro no encontrado"));
        actual.setListaPrecio(datos.getListaPrecio());
        actual.setArticulo(datos.getArticulo());
        actual.setPrecioVenta(datos.getPrecioVenta());
        return listaPrecioArticuloRepositorio.save(actual);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        if (!listaPrecioArticuloRepositorio.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Registro no encontrado");
        }
        listaPrecioArticuloRepositorio.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
