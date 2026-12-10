# FarmaStock — Gestión de Catálogo y Abastecimiento de Farmacia

Examen final · IS-882 Desarrollo Web · UNSCH 2026-II

Aplicación de inventario **web (Angular + Angular Material)** y **móvil (React Native + Expo)** que consume una **API REST (json-server)**, con una **capa compartida en TypeScript + Zod** para que todos validen exactamente lo mismo.

## Cómo ejecutarlo

### Opción A — Todo con Docker

```powershell
docker compose up --build
```

- Web: http://localhost:8080
- API: http://localhost:3000

### Opción B — Modo desarrollo

```powershell
npm ci
```

Terminal 1 (API):

```powershell
npm run api
```

Terminal 2 (web en http://localhost:4200):

```powershell
npm start
```

### App móvil (con la API encendida)

```powershell
cd mobile
```

```powershell
npm install
```

```powershell
npx expo start
```

Escanee el QR con **Expo Go** (el celular y la PC en la misma red Wi-Fi), o pulse `w` para abrirla en el navegador.

### Cuentas de demostración

| Rol | Usuario | Contraseña |
|---|---|---|
| Supervisor (acceso completo) | `admin` | `admin123` |
| Operador de almacén | `operador` | `operador123` |

Para restaurar los datos originales: `npm run seed`

## Pruebas

```powershell
npm test -- --watch=false --browsers=ChromeHeadless
```

```powershell
npm run test:api
```

- **24 pruebas Jasmine**: servicio HTTP (`productos.service.spec.ts`), reglas compartidas y modal del formulario.
- **13 pruebas de integración** de las reglas de negocio en la API.

## Estructura

```
├── shared/src/          Capa compartida: modelos, esquemas Zod, reglas y cola FIFO
├── src/app/             Web Angular
│   ├── core/            Servicios, sesión, validadores (+ pruebas)
│   ├── components/      Layout y diálogo de confirmación
│   └── pages/           Productos, Kardex, Conteos, Proveedores, Reportes
├── api/                 API REST sobre json-server (+ pruebas y generador de datos)
├── mobile/              App Expo del operador
├── db.json              Base de datos (123 productos)
├── Dockerfile           Multi-stage: node:20-alpine → nginx:alpine
├── nginx.conf           Enrutamiento SPA
├── docker-compose.yml   Web :8080 + API :3000
└── .github/workflows/ci-cd.yml
```

## Cumplimiento de la guía

### Reglas de negocio

| Regla | Dónde está |
|---|---|
| Prohibición de stock negativo | `shared/src/reglas.ts` → `validarStockDisponible`; `api/app.ts` → `confirmarMovimiento` |
| Movimientos inmutables y ajuste inverso | `api/app.ts` (PUT/DELETE → 405, `/movimientos/:id/revertir`); pantalla Kardex |
| Stock calculado, nunca editable | `calcularStock`; `stockActual` no se guarda en `db.json` |
| Alerta de punto de reorden (≤ mínimo) | `esStockCritico`; badges rojo/verde |
| SKU y código de barras únicos | `api/app.ts` → `exigirCodigosUnicos`; validadores asíncronos |
| Borrado lógico | `DELETE /productos/:id` |
| Validación de precios | `productoSchema`, `rentabilidadValidator` |
| Cola offline FIFO | `shared/src/sincronizacion.ts`; `mobile/src/estado.tsx` |
| Conflicto de stock entre dispositivos | La API responde 409 y el móvil lo notifica |
| Escaneo repetido suma +1 | `registrarEscaneo`; `mobile/src/pantallas/Conteo.tsx` |
| Roles y permisos | `puede()` en web, móvil y API |

### Entregables técnicos

| Requisito | Archivo |
|---|---|
| `buscarProductos`, `verificarSku`, `crearProducto`, `actualizarProducto` | `src/app/core/productos.service.ts` |
| `debounceTime(350)`, `distinctUntilChanged`, `switchMap`, `combineLatest`, ProgressBar | `src/app/pages/productos/productos-lista.ts` |
| Tabla Material con paginación y badges | `src/app/pages/productos/productos-lista.html` |
| Modal crear/editar con cierre controlado | `src/app/pages/productos/producto-dialog.ts` |
| Validación síncrona, asíncrona, cruzada y condicional | `producto-dialog.ts`, `src/app/core/validadores.ts` |
| Pruebas Jasmine con `provideHttpClientTesting` | `src/app/core/productos.service.spec.ts` |
| Docker multi-stage + Compose | `Dockerfile`, `nginx.conf`, `.dockerignore`, `docker-compose.yml` |
| CI/CD: test → build → docker (tag `github.sha`) | `.github/workflows/ci-cd.yml` |

## Mejoras adicionales

- Pantallas de Kardex, conteos con aprobación, proveedores y reportes financieros con exportación CSV.
- Alertas de productos próximos a vencer.
- Envíos idempotentes: un movimiento reintentado nunca se aplica dos veces.
- Diseño adaptable a pantallas pequeñas e interfaz en español.

> Proyecto académico: la autenticación es de demostración y no debe usarse en producción.

## Publicar en GitHub

La rama debe llamarse `main` para que se ejecute el pipeline. Cree un repositorio vacío en GitHub y, desde esta carpeta:

```powershell
git init -b main
```

```powershell
git add .
```

```powershell
git commit -m "FarmaStock: examen final IS-882"
```

```powershell
git remote add origin https://github.com/USUARIO/farmastock.git
```

```powershell
git push -u origin main
```
