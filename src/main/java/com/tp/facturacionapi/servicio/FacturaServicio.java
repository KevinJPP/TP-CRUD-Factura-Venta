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

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
public class FacturaServicio {

    private static final Logger log = LoggerFactory.getLogger(FacturaServicio.class);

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
    private ArcaWsfeService arcaWsfeService;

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

    @Transactional
    public FacturaReporteDTO crearFactura(FacturaRequestDTO dto) {
        Cliente cliente = clienteRepositorio.findById(dto.getClienteId())
                .orElseThrow(() -> new RuntimeException("Cliente no encontrado con ID: " + dto.getClienteId()));

        FacturaVenta factura = new FacturaVenta();
        factura.setNumero(System.currentTimeMillis());
        LocalDateTime fechaEmision = dto.getFechaEmision() != null ? dto.getFechaEmision() : LocalDateTime.now();
        factura.setFechaEmision(fechaEmision);
        factura.setEstado(dto.getEstado() != null ? dto.getEstado() : "EMITIDA");
        factura.setCliente(cliente);

        PuntoVenta puntoVenta = resolverPuntoVenta(dto.getPuntoVentaId());
        CondicionIva condicionIva = resolverCondicionIva(dto.getCondicionIvaId());
        factura.setPuntoVenta(puntoVenta);
        factura.setCondicionIva(condicionIva);

        String tipoComprobante = determinarTipoComprobante(condicionIva);
        boolean discriminaIva = "A".equals(tipoComprobante);

        TipoMoneda tipoMoneda = new TipoMoneda();
        tipoMoneda.setId(dto.getTipoMonedaId() != null ? dto.getTipoMonedaId() : 1L);
        factura.setTipoMoneda(tipoMoneda);

        double subtotalNeto = 0.0;
        double totalIva = 0.0;
        List<FacturaVentaDetalle> detalles = new ArrayList<>();

        if (dto.getDetalles() == null || dto.getDetalles().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La factura debe tener al menos un ítem.");
        }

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

        factura.setDetalles(detalles);
        double importeTotal = subtotalNeto + totalIva;
        factura.setImporteTotal(importeTotal);

        factura.setImporteCobrado(0.0);
        factura.setImporteSaldo(importeTotal);

        // Un comprobante sin CAE nunca debe quedar guardado como emitido: si ARCA falla o rechaza,
        // se corta acá y la transacción se revierte (no se guarda nada).
        ArcaWsfeService.CaeResultado caeRes;
        try {
            caeRes = arcaWsfeService.autorizarComprobante(fechaEmision.toLocalDate(), importeTotal);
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

        FacturaVenta facturaGuardada = facturaVentaRepositorio.save(factura);

        return new FacturaReporteDTO(
                facturaGuardada.getId(),
                facturaGuardada.getFechaEmision(),
                facturaGuardada.getEstado(),
                facturaGuardada.getImporteTotal(),
                cliente.getDenominacion()
        );
    }

    @Transactional
    public FacturaReporteDTO actualizarFactura(Long id, FacturaRequestDTO dto) {
        FacturaVenta factura = facturaVentaRepositorio.findById(id)
                .orElseThrow(() -> new RuntimeException("Factura no encontrada con ID: " + id));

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

        FacturaVenta facturaActualizada = facturaVentaRepositorio.save(factura);

        return new FacturaReporteDTO(
                facturaActualizada.getId(),
                facturaActualizada.getFechaEmision(),
                facturaActualizada.getEstado(),
                facturaActualizada.getImporteTotal(),
                facturaActualizada.getCliente().getDenominacion()
        );
    }

    @Transactional(readOnly = true)
    public FacturaComprobanteDTO obtenerComprobante(Long id) {
        FacturaVenta f = facturaVentaRepositorio.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Factura no encontrada con ID: " + id));

        String tipoComprobante = determinarTipoComprobante(f.getCondicionIva());
        boolean discriminaIva = "A".equals(tipoComprobante);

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
                    precio,
                    subtotal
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
                neto,
                iva,
                total
        );
    }

    @Transactional
    public void eliminarFactura(Long id) {
        FacturaVenta factura = facturaVentaRepositorio.findById(id)
                .orElseThrow(() -> new RuntimeException("Factura no encontrada con ID: " + id));

        factura.setEstado("ANULADA");
        facturaVentaRepositorio.save(factura);
    }
}