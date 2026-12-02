# Facturación API

Módulo de facturación electrónica: API REST en Spring Boot + frontend en TypeScript, integrado con los web services de **ARCA (ex AFIP)** en ambiente de **homologación** para obtener el CAE de cada comprobante.

> TP de [materia] — [Nombre y apellido / integrantes] — [año]

## Qué hace

- Alta y consulta de **clientes**, **artículos**, **listas de precios**, **puntos de venta**, **condiciones de IVA** y **monedas**.
- Armado de facturas con ítems tomados de una lista de precios. **El precio lo fija el servidor**, nunca el navegador.
- Facturas en **borrador** (editables, sin número fiscal) que después se **informan a ARCA** para obtener el CAE y pasar a `EMITIDA`.
- **Anulación** de facturas emitidas (los borradores se descartan directamente).
- Tipo de comprobante según la condición de IVA del cliente: **A** (discrimina IVA 21%) para Responsable Inscripto / Monotributo, **B** para el resto.
- Facturación en **pesos o dólares** (en dólares se informa la cotización; ARCA siempre se autoriza en pesos).
- Listado con **filtros** (fechas, estado, monto mínimo, nº, cliente), paginado en base de datos, con resumen de totales.
- **Comprobante imprimible** con CAE y vencimiento.
- Catálogo inicial tipo supermercado cargado automáticamente al arrancar (`DatosIniciales`).

## Stack

| Capa | Tecnología |
|---|---|
| Backend | Java 21, Spring Boot 3.3.0 (Web, Data JPA), Lombok |
| Base de datos | MySQL (`facturacion_db`) |
| ARCA | WSAA (login con certificado, firma CMS con BouncyCastle) y WSFEv1 (SOAP) |
| Frontend | HTML + TypeScript (módulos ES), sin framework |

## Arquitectura

```
src/main/java/com/tp/facturacionapi
├── controlador/   Endpoints REST (/api/...)
├── servicio/      FacturaServicio: reglas de negocio y flujo de la factura
├── repositorio/   Spring Data JPA
├── modelo/        Entidades y DTOs
├── arca/          ArcaWsaaService (token y sign) · ArcaWsfeService (CAE)
└── DatosIniciales.java   Seed del catálogo
frontend/          app.ts, services/, models/ → compila a dist/
```

### Flujo de una factura

```
        crear (informarAfip=false)                 informar-afip
cliente ───────────────────────────►  BORRADOR  ─────────────────►  EMITIDA ───► ANULADA
   │                                     ▲ editable                     ▲
   └──── crear (informarAfip=true) ──────┼────────────────────────────┘
                                         │  (pide CAE directo)
```

1. Se calculan los importes en el servidor a partir de la lista de precios.
2. Al informar, se obtiene el ticket de acceso (WSAA, cacheado en `ta-wsfe.cache` hasta cerca de su vencimiento), se consulta el último comprobante autorizado y se solicita el CAE al siguiente número (WSFE).
3. Si ARCA falla (`502`) o rechaza (`422`), la transacción se revierte: **nunca queda una factura emitida sin CAE**.
4. Si un borrador tiene más de 5 días de antigüedad, se emite con la fecha de hoy (restricción de ARCA para productos).

## Requisitos

- JDK 21
- MySQL 8 corriendo en `localhost:3306`
- Node.js (solo para compilar el frontend)
- Certificado y clave privada de **homologación** de ARCA, con el servicio WSFE habilitado para tu CUIT (ver [documentación de ARCA](https://www.afip.gob.ar/ws/))

## Configuración

Todo está en `src/main/resources/application.properties`.

**Base de datos**: crear la base y ajustar usuario/clave.

```sql
CREATE DATABASE facturacion_db;
```

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/facturacion_db?useSSL=false&serverTimezone=UTC
spring.datasource.username=root
spring.datasource.password=<tu clave>
```

Las tablas se crean solas (`ddl-auto=update`).

**ARCA**:

```properties
arca.wsaa.url=https://wsaahomo.afip.gov.ar/ws/services/LoginCms
arca.wsfe.url=https://wswhomo.afip.gov.ar/wsfev1/service.asmx
arca.cuit=<CUIT emisor>
arca.pto-vta=<punto de venta habilitado para WSFE>
arca.cbte-tipo=11                    # tipo de comprobante a emitir en ARCA
arca.condicion-iva-receptor-id=5
arca.private-key-path=<ruta>/privada_pkcs8.key   # clave privada en formato PKCS#8
arca.cert-path=<ruta>/certificado_test.crt
arca.cache-path=ta-wsfe.cache
```

> La clave privada debe estar en **PKCS#8**. Si la generaste con OpenSSL en formato tradicional, convertila:
> `openssl pkcs8 -topk8 -nocrypt -in privada.key -out privada_pkcs8.key`

## Cómo correrlo

**Backend** (puerto 8080):

```bash
./mvnw spring-boot:run        # en Windows: mvnw.cmd spring-boot:run
```

**Frontend**: compilar TypeScript y servir la carpeta con cualquier servidor estático (los módulos ES no andan abriendo el HTML con `file://`).

```bash
cd frontend
npm install
npx tsc                       # genera dist/
npx serve .                   # o: python -m http.server 5500
```

Abrir la URL que indique el servidor. El frontend espera la API en `http://localhost:8080/api` (se muestra un indicador "API conectada" arriba).

## Endpoints principales

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/facturas` | Listado filtrado y paginado (`fechaDesde`, `fechaHasta`, `estado`, `montoMinimo`, `id`, `cliente`, `page`, `size`) |
| GET | `/api/facturas/{id}` | Comprobante completo para ver/imprimir |
| GET | `/api/facturas/{id}/borrador` | Datos del borrador para seguir editándolo |
| POST | `/api/facturas` | Crear factura (`informarAfip: false` → borrador) |
| PUT | `/api/facturas/{id}` | Editar borrador / actualizar factura |
| POST | `/api/facturas/{id}/informar-afip` | Pedir el CAE de un borrador |
| DELETE | `/api/facturas/{id}` | Descartar borrador o anular factura emitida |
| GET/POST | `/api/clientes` | Clientes |
| GET | `/api/articulos` | Artículos |
| GET/POST/PUT/DELETE | `/api/listas-precios-articulos` (+ `/catalogo`) | Precios por lista |
| GET | `/api/listas-precios`, `/api/puntos-venta`, `/api/tipos-moneda` | Parámetros |
| GET/POST | `/api/condiciones-iva` | Condiciones de IVA |

## Decisiones de diseño

- **Precio del lado del servidor**: el front manda `listaPrecioArticuloId` y cantidad; el importe se recalcula siempre en el backend.
- **Borrador antes que CAE**: permite preparar y corregir facturas sin consumir numeración fiscal.
- **Atomicidad con ARCA**: la autorización ocurre dentro de la transacción; un error de ARCA deshace todo.
- **Dólares solo de presentación**: se guarda en pesos y la cotización se usa para mostrar el comprobante en USD.
- **Cache del ticket WSAA**: ARCA no permite pedir un token nuevo mientras el anterior sigue vigente, por eso se reutiliza hasta que le quedan menos de 5 minutos.

## Limitaciones conocidas

- Solo ambiente de **homologación**; no está probado contra producción.
- El IVA está fijo al 21%.
- Sin autenticación ni roles en la API (`@CrossOrigin("*")`), pensada para uso local.
- [completar con lo que falte / lo que dejaron afuera]

## Autores

- Kevin Puca
- Nicolas Bohm
