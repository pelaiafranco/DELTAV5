# Deal Command — Facturación & CRM

Dashboard de facturación con CRM integrado para gestión de deals inmobiliarios (private lending / real estate).

---

## Funcionalidades

### 📊 Dashboard
- KPIs: facturación filtrada, anual, participación del partner, valor del pipeline activo y deals cerrados
- Gráfico de barras mensual con tooltips al hover
- Donut chart por categoría interactivo
- Resumen del pipeline por etapa con valor total de fees

### 💰 Facturación
- CRUD completo de facturas
- Filtros por año, mes y categoría
- **Búsqueda** por descripción o categoría
- **Columnas ordenables** (fecha, descripción, categoría, monto)
- Total en tiempo real según filtros aplicados

### 🤝 Pipeline de Deals (CRM)
- Tablero Kanban con 6 etapas: Lead → Negociación → Due Diligence → Por Cerrar → Funded → Lost
- **Drag & drop** para mover deals entre columnas
- **Botones de acción rápida** en cada card para cambiar etapa sin abrir el detalle
- Indicadores visuales de urgencia: días para el cierre, vencidos, stale
- Valor total de fees por columna
- Alertas automáticas: deals listos para cerrar, próximos a vencer, sin movimiento +30 días
- Modal de detalle completo con cambio de estado inline

### 👤 Mi Parte
- Cálculo escalonado de participación: 10% / 15% / 20%
- Indicador del tier actual con barra de progreso
- Tabla detallada por tramo
- Desglose por categoría
- Evolución mensual de la participación en gráfico de barras

### ⚙️ General
- Toast notifications (sin `alert()` ni `confirm()` del browser)
- Confirmaciones via modal custom
- Export / Import de datos en JSON (backup y restauración)
- Datos persistidos en `localStorage` del navegador
- Diseño dark mode, responsive para mobile

---

## Categorías de ingresos

- Origination Fees
- Extension Fees
- Property Management
- Broker Fees
- Realtor Fees
- Other Deals

## Etapas del pipeline

| Etapa | Color |
|-------|-------|
| Lead / Prospecto | Gris |
| En Negociación | Amarillo |
| Due Diligence | Azul |
| Aprobado / Por Cerrar | Violeta |
| Cerrado / Funded | Verde |
| Vencido / Lost | Rojo |

---

## Estructura del proyecto

```
deal-command/
├── index.html        # Entry point HTML
├── main.jsx          # App completa en React (un solo archivo)
├── package.json      # Dependencias
├── vite.config.js    # Configuración de Vite
├── vercel.json       # Configuración de routing para Vercel
└── README.md         # Este archivo
```

---

## Deploy en Vercel

### Opción A: Desde GitHub (recomendada)

1. Creá un repositorio en [github.com](https://github.com) y subí los archivos
2. Andá a [vercel.com](https://vercel.com) → login con GitHub
3. Click en **"Add New Project"**
4. Seleccioná el repositorio
5. Vercel detecta Vite automáticamente — dejá todo por default
6. Click en **"Deploy"**
7. En ~2 minutos tenés tu URL tipo `deal-command.vercel.app`

### Opción B: Desde la terminal

```bash
# Instalar Vercel CLI
npm install -g vercel

# Desde la carpeta del proyecto
npm install
vercel
```

---

## Desarrollo local

```bash
# Instalar dependencias
npm install

# Correr en modo desarrollo
npm run dev
# → Abre en http://localhost:5173

# Build para producción
npm run build
```

---

## Datos y backup

- Los datos se guardan en `localStorage` del navegador — son **locales a cada dispositivo/navegador**
- Usá **"↓ Exportar"** para descargar un `.json` con todos tus datos
- Usá **"↑ Importar"** para restaurar un backup o migrar a otro dispositivo
- Para compartir datos entre dispositivos: uno exporta el JSON, el otro lo importa

> ⚠️ Si borrás el caché o los datos del navegador, perdés la información. Hacé backups periódicos.

---

## Stack técnico

- [React 18](https://react.dev/) — UI
- [Vite 5](https://vitejs.dev/) — Build tool
- Sin librerías de UI externas — todo custom con CSS-in-JS inline
- Sin base de datos — localStorage del navegador
