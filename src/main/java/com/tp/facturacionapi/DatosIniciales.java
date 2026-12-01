package com.tp.facturacionapi;

import com.tp.facturacionapi.modelo.Articulo;
import com.tp.facturacionapi.modelo.CondicionIva;
import com.tp.facturacionapi.modelo.ListaPrecio;
import com.tp.facturacionapi.modelo.ListaPrecioArticulo;
import com.tp.facturacionapi.modelo.PuntoVenta;
import com.tp.facturacionapi.modelo.TipoMoneda;
import com.tp.facturacionapi.repositorio.ArticuloRepositorio;
import com.tp.facturacionapi.repositorio.CondicionIvaRepositorio;
import com.tp.facturacionapi.repositorio.ListaPrecioArticuloRepositorio;
import com.tp.facturacionapi.repositorio.ListaPrecioRepositorio;
import com.tp.facturacionapi.repositorio.PuntoVentaRepositorio;
import com.tp.facturacionapi.repositorio.TipoMonedaRepositorio;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Carga un catálogo tipo supermercado al arrancar. Es seguro correrlo muchas veces:
 *  - crea solo los artículos cuyo código todavía no existe,
 *  - asigna precio solo a los artículos que no tienen ninguno (no pisa precios ya cargados).
 */
@Configuration
public class DatosIniciales {

    // {codigo, denominacion, precio}
    private static final Object[][] CATALOGO = {
            // Almacén
            {"ALM-001", "Fideos tirabuzón 500 g", 1250.0},
            {"ALM-002", "Fideos spaghetti 500 g", 1180.0},
            {"ALM-003", "Fideos moñito 500 g", 1190.0},
            {"ALM-004", "Arroz largo fino 1 kg", 1890.0},
            {"ALM-005", "Arroz integral 1 kg", 2350.0},
            {"ALM-006", "Harina 000 1 kg", 980.0},
            {"ALM-007", "Harina de maíz (polenta) 500 g", 890.0},
            {"ALM-008", "Azúcar 1 kg", 1320.0},
            {"ALM-009", "Sal fina 500 g", 720.0},
            {"ALM-010", "Aceite de girasol 900 ml", 2650.0},
            {"ALM-011", "Aceite de oliva 500 ml", 7900.0},
            {"ALM-012", "Puré de tomate 520 g", 980.0},
            {"ALM-013", "Salsa de tomate 340 g", 850.0},
            {"ALM-014", "Lentejas 400 g", 1450.0},
            {"ALM-015", "Garbanzos 400 g", 1380.0},
            {"ALM-016", "Atún en aceite 170 g", 2900.0},
            {"ALM-017", "Mayonesa 475 g", 2300.0},
            {"ALM-018", "Vinagre de alcohol 500 ml", 780.0},
            // Desayuno y dulces
            {"DES-001", "Yerba mate 1 kg", 4890.0},
            {"DES-002", "Café molido 250 g", 5200.0},
            {"DES-003", "Té en saquitos x25", 1600.0},
            {"DES-004", "Mermelada de durazno 454 g", 2100.0},
            {"DES-005", "Dulce de leche 400 g", 2750.0},
            {"DES-006", "Galletitas de agua", 1050.0},
            {"DES-007", "Galletitas dulces 300 g", 1500.0},
            {"DES-008", "Cereales 300 g", 3400.0},
            // Lácteos y fiambres
            {"LAC-001", "Leche entera 1 L", 1450.0},
            {"LAC-002", "Leche descremada 1 L", 1450.0},
            {"LAC-003", "Yogur bebible 1 L", 2100.0},
            {"LAC-004", "Queso cremoso 1 kg", 8900.0},
            {"LAC-005", "Manteca 200 g", 2600.0},
            {"LAC-006", "Huevos docena", 3600.0},
            // Bebidas
            {"BEB-001", "Agua mineral 2 L", 1100.0},
            {"BEB-002", "Agua con gas 500 ml", 750.0},
            {"BEB-003", "Gaseosa cola 2,25 L", 2400.0},
            {"BEB-004", "Gaseosa lima-limón 2,25 L", 2300.0},
            {"BEB-005", "Jugo en polvo naranja", 350.0},
            {"BEB-006", "Cerveza rubia lata 473 ml", 1500.0},
            {"BEB-007", "Vino tinto 750 ml", 4200.0},
            // Limpieza e higiene
            {"LIM-001", "Detergente 750 ml", 2200.0},
            {"LIM-002", "Lavandina 1 L", 1000.0},
            {"LIM-003", "Jabón en polvo 800 g", 3900.0},
            {"LIM-004", "Papel higiénico x4", 2800.0},
            {"LIM-005", "Rollo de cocina x3", 2500.0},
            {"LIM-006", "Jabón de tocador x3", 2100.0},
            {"LIM-007", "Shampoo 400 ml", 3700.0},
            {"LIM-008", "Pasta dental 90 g", 1800.0},
            // Artículo que ya estaba cargado en la base sin precio
            {"ART-100", "Monitor 24 pulgadas", 185000.0},
    };

    // {palabra clave para detectar si ya existe, denominacion a crear}
    private static final String[][] CONDICIONES_IVA = {
            {"responsable inscripto", "IVA Responsable Inscripto"},
            {"monotribut", "Responsable Monotributo"},
            {"exento", "IVA Sujeto Exento"},
            {"consumidor final", "Consumidor Final"},
    };

    /** Crea las 4 condiciones frente al IVA que todavía no existan (no toca las ya cargadas). */
    @Bean
    CommandLineRunner cargarCondicionesIva(CondicionIvaRepositorio condiciones) {
        return args -> {
            for (String[] c : CONDICIONES_IVA) {
                boolean existe = condiciones.findAll().stream().anyMatch(ci ->
                        ci.getDenominacion() != null && ci.getDenominacion().toLowerCase().contains(c[0]));
                if (!existe) {
                    CondicionIva nueva = new CondicionIva();
                    nueva.setDenominacion(c[1]);
                    condiciones.save(nueva);
                }
            }
        };
    }

    @Bean
    @Order(1)
    CommandLineRunner cargarArticulos(ArticuloRepositorio articulos,
                                      ListaPrecioRepositorio listas,
                                      ListaPrecioArticuloRepositorio precios) {
        return args -> {
            ListaPrecio lista = listas.findAll().stream().findFirst().orElseGet(() -> {
                ListaPrecio nueva = new ListaPrecio();
                nueva.setCodigo("LP-GENERAL");
                nueva.setDenominacion("Lista general");
                return listas.save(nueva);
            });

            Map<String, Articulo> porCodigo = new HashMap<>();
            articulos.findAll().forEach(a -> porCodigo.putIfAbsent(a.getCodigo(), a));

            Set<Long> conPrecio = new HashSet<>();
            precios.findAll().forEach(p -> conPrecio.add(p.getArticulo().getId()));

            for (Object[] fila : CATALOGO) {
                String codigo = (String) fila[0];
                Articulo a = porCodigo.get(codigo);
                if (a == null) {
                    a = new Articulo();
                    a.setCodigo(codigo);
                    a.setDenominacion((String) fila[1]);
                    a = articulos.save(a);
                }
                if (!conPrecio.contains(a.getId())) {
                    ListaPrecioArticulo lpa = new ListaPrecioArticulo();
                    lpa.setListaPrecio(lista);
                    lpa.setArticulo(a);
                    lpa.setPrecioVenta((Double) fila[2]);
                    precios.save(lpa);
                }
            }
        };
    }

    /** Descuento de la lista Mayorista respecto del precio de lista (5 %). */
    private static final double DESCUENTO_MAYORISTA = 0.05;

    // {codigo de articulo, % de descuento} para la lista "Precios especiales"
    private static final Object[][] ESPECIALES = {
            {"ALM-001", 10.0},  // Fideos tirabuzón 500 g
            {"ALM-002", 10.0},  // Fideos spaghetti 500 g
            {"ALM-004", 15.0},  // Arroz largo fino 1 kg
            {"ALM-010", 12.0},  // Aceite de girasol 900 ml
            {"DES-001", 20.0},  // Yerba mate 1 kg
            {"DES-005", 15.0},  // Dulce de leche 400 g
            {"LAC-001", 8.0},   // Leche entera 1 L
            {"LAC-006", 10.0},  // Huevos docena
            {"BEB-001", 10.0},  // Agua mineral 2 L
            {"BEB-003", 15.0},  // Gaseosa cola 2,25 L
            {"LIM-001", 12.0},  // Detergente 750 ml
            {"LIM-004", 18.0},  // Papel higiénico x4
    };

    /**
     * Crea las listas "Mayorista" y "Precios especiales" si no existen.
     * Mayorista se completa con TODOS los artículos al 95 % del precio vigente (5 % más barato);
     * solo agrega los artículos que todavía no están en la lista, así que no pisa cambios manuales.
     * Precios especiales se completa con una selección de artículos (tabla ESPECIALES), cada uno con su % de descuento.
     */
    @Bean
    @Order(2)
    CommandLineRunner cargarListasMayoristaYEspeciales(ArticuloRepositorio articulos,
                                                       ListaPrecioRepositorio listas,
                                                       ListaPrecioArticuloRepositorio precios) {
        return args -> {
            ListaPrecio mayorista = obtenerOCrearLista(listas, ListaPrecio.COD_MAYORISTA, "Mayorista");
            ListaPrecio especiales = obtenerOCrearLista(listas, ListaPrecio.COD_ESPECIALES, "Precios especiales");

            // Precio vigente de cada artículo = el de "Todas las listas" (sin contar Mayorista ni Especiales)
            Map<Long, Double> precioBase = new HashMap<>();
            for (ListaPrecioArticulo p : precios.findAllByOrderByIdAsc()) {
                String cod = p.getListaPrecio() == null ? null : p.getListaPrecio().getCodigo();
                if (ListaPrecio.COD_MAYORISTA.equals(cod) || ListaPrecio.COD_ESPECIALES.equals(cod)) continue;
                if (p.getArticulo() != null) precioBase.put(p.getArticulo().getId(), p.getPrecioVenta());
            }

            Set<Long> yaEnMayorista = new HashSet<>();
            precios.findByListaPrecioIdOrderByIdAsc(mayorista.getId())
                    .forEach(p -> { if (p.getArticulo() != null) yaEnMayorista.add(p.getArticulo().getId()); });

            for (Articulo a : articulos.findAll()) {
                Double base = precioBase.get(a.getId());
                if (base == null || yaEnMayorista.contains(a.getId())) continue;
                ListaPrecioArticulo lpa = new ListaPrecioArticulo();
                lpa.setListaPrecio(mayorista);
                lpa.setArticulo(a);
                lpa.setPrecioVenta(Math.round(base * (1 - DESCUENTO_MAYORISTA) * 100.0) / 100.0);
                precios.save(lpa);
            }

            // Precios especiales: solo los artículos de ESPECIALES, cada uno con su % de descuento
            Map<String, Articulo> porCodigo = new HashMap<>();
            articulos.findAll().forEach(a -> porCodigo.putIfAbsent(a.getCodigo(), a));

            Set<Long> yaEnEspeciales = new HashSet<>();
            precios.findByListaPrecioIdOrderByIdAsc(especiales.getId())
                    .forEach(p -> { if (p.getArticulo() != null) yaEnEspeciales.add(p.getArticulo().getId()); });

            for (Object[] fila : ESPECIALES) {
                Articulo a = porCodigo.get((String) fila[0]);
                if (a == null || yaEnEspeciales.contains(a.getId())) continue;
                Double base = precioBase.get(a.getId());
                if (base == null) continue;
                double descuento = (Double) fila[1] / 100.0;
                ListaPrecioArticulo lpa = new ListaPrecioArticulo();
                lpa.setListaPrecio(especiales);
                lpa.setArticulo(a);
                lpa.setPrecioVenta(Math.round(base * (1 - descuento) * 100.0) / 100.0);
                precios.save(lpa);
            }
        };
    }

    private static ListaPrecio obtenerOCrearLista(ListaPrecioRepositorio listas, String codigo, String denominacion) {
        return listas.findAll().stream()
                .filter(l -> codigo.equals(l.getCodigo()))
                .findFirst()
                .orElseGet(() -> {
                    ListaPrecio nueva = new ListaPrecio();
                    nueva.setCodigo(codigo);
                    nueva.setDenominacion(denominacion);
                    return listas.save(nueva);
                });
    }

    // {numero, descripcion} de los puntos de venta extra
    private static final Object[][] PUNTOS_VENTA = {
            {2, "Godoy Cruz"},
            {3, "Guaymallén"},
    };

    /** Crea los puntos de venta Godoy Cruz y Guaymallén si todavía no existen (no toca los ya cargados). */
    @Bean
    @Order(3)
    CommandLineRunner cargarPuntosVenta(PuntoVentaRepositorio puntosVenta) {
        return args -> {
            for (Object[] fila : PUNTOS_VENTA) {
                int numero = (Integer) fila[0];
                boolean existe = puntosVenta.findAll().stream().anyMatch(pv -> pv.getNumero() == numero);
                if (!existe) {
                    PuntoVenta nuevo = new PuntoVenta();
                    nuevo.setNumero(numero);
                    nuevo.setDescripcion((String) fila[1]);
                    puntosVenta.save(nuevo);
                }
            }
        };
    }

    /** Se asegura de que existan las monedas Pesos (ARS) y Dólar (USD). No toca las ya cargadas. */
    @Bean
    @Order(4)
    CommandLineRunner cargarMonedas(TipoMonedaRepositorio monedas) {
        return args -> {
            List<TipoMoneda> todas = monedas.findAll();
            boolean hayPesos = todas.stream().anyMatch(m -> contiene(m, "peso", "ars"));
            boolean hayDolar = todas.stream().anyMatch(m -> contiene(m, "dólar", "dolar", "usd"));
            // Pesos primero: el sistema usa el id 1 como moneda por defecto
            if (!hayPesos) {
                TipoMoneda pesos = new TipoMoneda();
                pesos.setDenominacion("Pesos (ARS)");
                monedas.save(pesos);
            }
            if (!hayDolar) {
                TipoMoneda dolar = new TipoMoneda();
                dolar.setDenominacion("Dólar (USD)");
                monedas.save(dolar);
            }
        };
    }

    private static boolean contiene(TipoMoneda m, String... claves) {
        if (m.getDenominacion() == null) return false;
        String d = m.getDenominacion().toLowerCase();
        for (String c : claves) {
            if (d.contains(c)) return true;
        }
        return false;
    }
}
