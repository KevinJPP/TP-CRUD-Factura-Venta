package com.tp.facturacionapi.servicio;

import com.tp.facturacionapi.arca.ArcaWsfeService;
import com.tp.facturacionapi.modelo.*;
import com.tp.facturacionapi.repositorio.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
public class FacturaServicio {

    private static final Logger log = LoggerFactory.getLogger(FacturaServicio.class);

    public static final String ESTADO_BORRADOR = "BORRADOR";

    @Autowired
    private FacturaVentaRepositorio facturaVentaRepositorio;

    @Autowired
    private ClienteRepositorio clienteRepositorio;

    @Autowired
    private ListaPrecioArticuloRepositorio listaPrecioArticuloRepositorio;

    @Autowired
    private PuntoVentaRepositorio puntoVentaRepositorio;

    @Autowired
    private CondicionIvaRepositorio condicionIvaRepositorio;

    @Autowired
    private TipoMonedaRepositorio tipoMonedaRepositorio;

    @Autowired
    private ArcaWsfeService arcaWsfeService;

    private static boolean esDolar(TipoMoneda moneda) {
        if (moneda == null || moneda.getDenominacion() == null) {
            return false;
        }
        String d = moneda.getDenominacion().toLowerCase(Locale.ROOT);
        return d.contains("dólar") || d.contains("dolar") || d.contains("usd");
    }

    private static double aMoneda(double montoPesos, double cotizacion) {
        return Math.round(montoPesos / cotizacion * 100.0) / 100.0;
    }

    private PuntoVenta resolverPuntoVenta(Long id) {
        Long targetId = id != null ? id : 1L;
        return puntoVentaRepositorio.findById(targetId)
                .orElseThrow(() -> new RuntimeException("Punto de venta no encontrado con ID: " + targetId));
    }

    private CondicionIva resolverCondicionIva(Long id) {
        Long targetId = id != null ? id : 1L;
        return condicionIvaRepositorio.findById(targetId)
                .orElseThrow(() -> new RuntimeException("Condición de IVA no encontrada con ID: " + targetId));
    }

    private String determinarTipoComprobante(CondicionIva condicionIva) {
        if (condicionIva == null || condicionIva.getDenominacion() == null) {
            return "B";
        }
        String denom = condicionIva.getDenominacion().toLowerCase(Locale.ROOT);
        if (denom.contains("responsable") || denom.contains("monotributo")) {
            return "A";
        }
        return "B";
    }

    private static String resumir(String mensaje) {
        if (mensaje == null || mensaje.isBlank()) {
            return "sin detalle";
        }
        return mensaje.length() > 300 ? mensaje.substring(0, 300) + "…" : mensaje;
    }

    /**
     * Carga en la factura todos los datos que vienen del formulario (cliente, punto de venta, IVA, moneda
     * e ítems) y recalcula los importes. Lo comparten la creación y la edición de un borrador.
     */
    private void aplicarDatos(FacturaVenta factura, FacturaRequestDTO dto) {
        Cliente cliente = clienteRepositorio.findById(dto.getClienteId())
                .orElseThrow(() -> new RuntimeException("Cliente no encontrado con ID: " + dto.getClienteId()));
        factura.setCliente(cliente);

        LocalDateTime fechaEmision = dto.getFechaEmision() != null ? dto.getFechaEmision() : LocalDateTime.now();
        factura.setFechaEmision(fechaEmision);

        PuntoVenta puntoVenta = resolverPuntoVenta(dto.getPuntoVentaId());
        CondicionIva condicionIva = resolverCondicionIva(dto.getCondicionIvaId());
        factura.setPuntoVenta(puntoVenta);
        factura.setCondicionIva(condicionIva);

        String tipoComprobante = determinarTipoComprobante(condicionIva);
        boolean discriminaIva = "A".equals(tipoComprobante);

        Long monedaId = dto.getTipoMonedaId() != null ? dto.getTipoMonedaId() : 1L;
        TipoMoneda tipoMoneda = tipoMonedaRepositorio.findById(monedaId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Moneda no encontrada con ID: " + monedaId));
        factura.setTipoMoneda(tipoMoneda);
        if (esDolar(tipoMoneda)) {
            if (dto.getCotizacion() == null || dto.getCotizacion() <= 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Para facturar en dólares indicá la cotización del dólar.");
            }
            // Los precios de la lista están en pesos y ARCA se autoriza en pesos: el importe guardado
            // sigue siendo en pesos y la cotización se usa para mostrar el comprobante en dólares.
            factura.setCotizacion(dto.getCotizacion());
        } else {
            factura.setCotizacion(null);
        }

        if (dto.getDetalles() == null || dto.getDetalles().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La factura debe tener al menos un ítem.");
        }

        double subtotalNeto = 0.0;
        double totalIva = 0.0;
        List<FacturaVentaDetalle> detalles = new ArrayList<>();

        for (FacturaDetalleRequestDTO itemDto : dto.getDetalles()) {
            if (itemDto.getListaPrecioArticuloId() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cada ítem debe indicar listaPrecioArticuloId.");
            }
            if (itemDto.getCantidad() == null || itemDto.getCantidad() <= 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La cantidad de cada ítem debe ser mayor a 0.");
            }

            ListaPrecioArticulo lpa = listaPrecioArticuloRepositorio.findById(itemDto.getListaPrecioArticuloId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                            "Registro de lista de precios no encontrado con ID: " + itemDto.getListaPrecioArticuloId()));

            // El precio lo fija el servidor: sale de la lista de precios, nunca del navegador.
            double precio = lpa.getPrecioVenta();

            FacturaVentaDetalle detalle = new FacturaVentaDetalle();
            detalle.setListaPrecioArticulo(lpa);
            detalle.setCantidad(itemDto.getCantidad());
            detalle.setPrecioUnitario(precio);

            double subtotalItem = itemDto.getCantidad() * precio;
            subtotalNeto += subtotalItem;
            if (discriminaIva) {
                totalIva += subtotalItem * 0.21;
            }

            detalle.setFacturaVenta(factura);
            detalles.add(detalle);
        }

        // En una edición se reemplazan los ítems en la misma colección (orphanRemoval borra los viejos).
        if (factura.getDetalles() == null) {
            factura.setDetalles(new ArrayList<>());
        }
        factura.getDetalles().clear();
        factura.getDetalles().addAll(detalles);

        double importeTotal = subtotalNeto + totalIva;
        factura.setImporteTotal(importeTotal);
        factura.setImporteCobrado(0.0);
        factura.setImporteSaldo(importeTotal);
    }

    /**
     * Pide el CAE a ARCA y completa los datos fiscales de la factura. Un comprobante sin CAE nunca debe
     * quedar como emitido: si ARCA falla o rechaza, se corta acá y la transacción se revierte.
     */
    private void autorizarEnArca(FacturaVenta factura) {
        ArcaWsfeService.CaeResultado caeRes;
        try {
            caeRes = arcaWsfeService.autorizarComprobante(
                    factura.getFechaEmision().toLocalDate(), factura.getImporteTotal());
        } catch (Exception ex) {
            log.error("Falló la comunicación con ARCA al autorizar la factura", ex);
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "No se pudo autorizar el comprobante en ARCA: " + resumir(ex.getMessage()), ex);
        }

        if (!"A".equalsIgnoreCase(caeRes.resultado()) || caeRes.cae() == null) {
            log.warn("ARCA rechazó el comprobante: {}", caeRes.motivoRechazo());
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "ARCA rechazó el comprobante: " + resumir(caeRes.motivoRechazo()));
        }

        factura.setNumero(caeRes.numeroComprobante());
        factura.setResultadoAfip(caeRes.resultado());
        factura.setCae(caeRes.cae());
        factura.setCaeFechaVencimiento(caeRes.caeFechaVencimiento());
        factura.setMotivoRechazo(null);
        factura.setEstado("EMITIDA");
    }

    private FacturaReporteDTO aReporte(FacturaVenta f) {
        return new FacturaReporteDTO(
                f.getId(),
                f.getFechaEmision(),
                f.getEstado(),
                f.getImporteTotal(),
                f.getCliente() != null ? f.getCliente().getDenominacion() : null
        );
    }

    private FacturaVenta buscarBorrador(Long id) {
        FacturaVenta factura = facturaVentaRepositorio.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Factura no encontrada con ID: " + id));
        if (!ESTADO_BORRADOR.equals(factura.getEstado())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "La factura #" + id + " ya no es un borrador (estado: " + factura.getEstado() + ").");
        }
        return factura;
    }

    /**
     * Crea la factura. Con informarAfip=false (o sin el campo = true, como antes) se guarda como BORRADOR
     * sin pasar por ARCA; queda editable hasta que se la informe con {@link #informarAfip(Long)}.
     */
    @Transactional
    public FacturaReporteDTO crearFactura(FacturaRequestDTO dto) {
        if (dto.getClienteId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Elegí un cliente.");
        }
        boolean informar = dto.getInformarAfip() == null || dto.getInformarAfip();

        FacturaVenta factura = new FacturaVenta();
        factura.setNumero(0L);
        aplicarDatos(factura, dto);

        if (informar) {
            autorizarEnArca(factura);
            if (dto.getEstado() != null && !ESTADO_BORRADOR.equals(dto.getEstado())) {
                factura.setEstado(dto.getEstado());
            }
        } else {
            // Sin CAE ni número fiscal todavía: el número real lo asigna ARCA al informarla.
            factura.setEstado(ESTADO_BORRADOR);
        }

        return aReporte(facturaVentaRepositorio.save(factura));
    }

    /** Informa a ARCA un borrador guardado antes: pide el CAE y lo pasa a EMITIDA. */
    @Transactional
    public FacturaReporteDTO informarAfip(Long id) {
        FacturaVenta factura = buscarBorrador(id);

        if (factura.getCliente() == null || factura.getDetalles() == null || factura.getDetalles().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El borrador necesita cliente y al menos un ítem para informarse.");
        }

        // ARCA solo acepta fechas de hasta 5 días de diferencia para productos: si el borrador quedó
        // viejo (o sin fecha), se emite con la fecha de hoy.
        LocalDate hoy = LocalDate.now();
        LocalDateTime fecha = factura.getFechaEmision();
        if (fecha == null || Math.abs(ChronoUnit.DAYS.between(fecha.toLocalDate(), hoy)) > 5) {
            factura.setFechaEmision(hoy.atStartOfDay());
        }

        autorizarEnArca(factura);
        return aReporte(facturaVentaRepositorio.save(factura));
    }

    /** Datos de un borrador para volver a cargarlo en el formulario. */
    @Transactional(readOnly = true)
    public FacturaBorradorDTO obtenerBorrador(Long id) {
        FacturaVenta f = buscarBorrador(id);
        Cliente c = f.getCliente();

        List<FacturaBorradorDTO.Item> items = new ArrayList<>();
        for (FacturaVentaDetalle d : f.getDetalles()) {
            Articulo a = d.getArticulo();
            items.add(new FacturaBorradorDTO.Item(
                    d.getListaPrecioArticulo() != null ? d.getListaPrecioArticulo().getId() : null,
                    a != null ? a.getId() : null,
                    a != null ? a.getCodigo() : null,
                    a != null ? a.getDenominacion() : "Artículo sin datos",
                    d.getCantidad(),
                    d.getPrecioUnitario()
            ));
        }

        return new FacturaBorradorDTO(
                f.getId(),
                f.getFechaEmision(),
                c != null ? c.getId() : null,
                c != null ? c.getDenominacion() : null,
                c != null ? c.getCuit() : null,
                f.getCondicionIva() != null ? f.getCondicionIva().getId() : null,
                f.getPuntoVenta() != null ? f.getPuntoVenta().getId() : null,
                f.getTipoMoneda() != null ? f.getTipoMoneda().getId() : null,
                f.getCotizacion(),
                items
        );
    }

    @Transactional
    public FacturaReporteDTO actualizarFactura(Long id, FacturaRequestDTO dto) {
        FacturaVenta factura = facturaVentaRepositorio.findById(id)
                .orElseThrow(() -> new RuntimeException("Factura no encontrada con ID: " + id));

        boolean esBorrador = ESTADO_BORRADOR.equals(factura.getEstado());

        // La única forma de pasar de borrador a emitida es informarla a ARCA (y no al revés).
        if (dto.getEstado() != null && !dto.getEstado().equals(factura.getEstado())
                && (esBorrador || ESTADO_BORRADOR.equals(dto.getEstado()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    esBorrador ? "Un borrador solo pasa a emitida al informarlo a ARCA."
                               : "Una factura ya emitida no puede volver a borrador.");
        }

        // Un borrador se puede editar completo (cliente, ítems, moneda…): todavía no tiene CAE.
        if (esBorrador && dto.getDetalles() != null) {
            if (dto.getClienteId() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Elegí un cliente.");
            }
            aplicarDatos(factura, dto);
            return aReporte(facturaVentaRepositorio.save(factura));
        }

        if (dto.getFechaEmision() != null) {
            factura.setFechaEmision(dto.getFechaEmision());
        }
        if (dto.getEstado() != null) {
            factura.setEstado(dto.getEstado());
        }
        if (dto.getClienteId() != null) {
            Cliente cliente = clienteRepositorio.findById(dto.getClienteId())
                    .orElseThrow(() -> new RuntimeException("Cliente no encontrado con ID: " + dto.getClienteId()));
            factura.setCliente(cliente);
        }
        if (dto.getPuntoVentaId() != null) {
            factura.setPuntoVenta(resolverPuntoVenta(dto.getPuntoVentaId()));
        }
        if (dto.getCondicionIvaId() != null) {
            factura.setCondicionIva(resolverCondicionIva(dto.getCondicionIvaId()));
        }

        return aReporte(facturaVentaRepositorio.save(factura));
    }

    @Transactional(readOnly = true)
    public FacturaComprobanteDTO obtenerComprobante(Long id) {
        FacturaVenta f = facturaVentaRepositorio.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Factura no encontrada con ID: " + id));

        String tipoComprobante = determinarTipoComprobante(f.getCondicionIva());
        boolean discriminaIva = "A".equals(tipoComprobante);

        boolean enDolares = esDolar(f.getTipoMoneda()) && f.getCotizacion() != null && f.getCotizacion() > 0;
        double cot = enDolares ? f.getCotizacion() : 1.0;

        List<FacturaComprobanteDTO.Item> items = new ArrayList<>();
        double neto = 0.0;
        for (FacturaVentaDetalle d : f.getDetalles()) {
            double cantidad = d.getCantidad() != null ? d.getCantidad() : 0.0;
            double precio = d.getPrecioUnitario() != null ? d.getPrecioUnitario() : 0.0;
            double subtotal = cantidad * precio;
            neto += subtotal;

            Articulo a = d.getArticulo();
            items.add(new FacturaComprobanteDTO.Item(
                    a != null ? a.getId() : null,
                    a != null ? a.getCodigo() : null,
                    a != null ? a.getDenominacion() : "Artículo sin datos",
                    cantidad,
                    enDolares ? aMoneda(precio, cot) : precio,
                    enDolares ? aMoneda(subtotal, cot) : subtotal
            ));
        }

        Cliente c = f.getCliente();
        PuntoVenta pv = f.getPuntoVenta();
        double total = f.getImporteTotal();
        double iva = discriminaIva ? Math.max(0.0, total - neto) : 0.0;

        return new FacturaComprobanteDTO(
                f.getId(),
                f.getNumero(),
                tipoComprobante,
                pv != null ? pv.getNumero() : null,
                pv != null ? pv.getDomicilioComercial() : null,
                f.getFechaEmision(),
                f.getEstado(),
                f.getCondicionIva() != null ? f.getCondicionIva().getDenominacion() : null,
                f.getTipoMoneda() != null ? f.getTipoMoneda().getDenominacion() : null,
                f.getCae(),
                f.getCaeFechaVencimiento(),
                c != null ? c.getDenominacion() : null,
                c != null ? c.getCuit() : null,
                c != null ? c.getDomicilio() : null,
                items,
                enDolares ? aMoneda(neto, cot) : neto,
                enDolares ? aMoneda(iva, cot) : iva,
                enDolares ? aMoneda(total, cot) : total,
                enDolares ? "USD" : "ARS",
                enDolares ? cot : null,
                total
        );
    }

    @Transactional
    public void eliminarFactura(Long id) {
        FacturaVenta factura = facturaVentaRepositorio.findById(id)
                .orElseThrow(() -> new RuntimeException("Factura no encontrada con ID: " + id));

        // Un borrador nunca se informó a ARCA: se descarta sin dejar rastro en vez de "anularlo".
        if (ESTADO_BORRADOR.equals(factura.getEstado())) {
            facturaVentaRepositorio.delete(factura);
            return;
        }

        factura.setEstado("ANULADA");
        facturaVentaRepositorio.save(factura);
    }
}