# Delta AI Signal Engine y Lead Scoring — especificación v1.1.0

Estado: **implementado y testeado localmente** (31 tests). **No está en producción**: no hay proveedor de datos conectado todavía y los programas de lenders usan un seed hasta cargar `lenders.json`. La matriz de Delta ya tiene las decisiones de Franco del 30/11/2026 (v1.1.0).

**Encaje con lo existente:** el artifact "Delta Bridge Origination" ya es el CRM/UI de originación (colecciones leads, signals, channels, initiatives, runs, loans) y su score hoy se carga a mano o lo pone el agente semanal sin desglose. Este motor no lo reemplaza: es el cálculo explicable que ese agente corre antes de escribir en `signals` (ver §9). Deal Command (este repo) sigue siendo la app de facturación y pipeline.

## 1. Objetivo

Detectar quién necesita capital inmobiliario, para qué, cuándo, y si su operación entra en algún programa que Delta puede colocar. La salida no es una lista de contactos: es un ranking de oportunidades con puntaje 0–100, cada punto justificado con evidencia y una fuente verificable.

## 2. Principios (no negociables, aplicados en código)

| Regla | Dónde se aplica |
|---|---|
| Sin URL http(s) de la fuente original, la señal se rechaza | `signal.js → validateSignal` |
| La evidencia es una cita literal; si viene el texto crudo, se verifica que la cita esté en él | `validateSignal` |
| Ningún dato del deal o del contacto entra sin procedencia (`stated`, `derived` con fórmula, `provider`, `public_record`) | `validateSignal` |
| Lo que falta queda `null` y aparece en `missing_data`; nunca suma como si existiera | `scoring.js` |
| Autopromoción de lenders y negaciones ("not looking for") se descartan | `classifier.js` |
| Un proveedor de tendencias (Whop) no puede generar leads | `providers/index.js` |
| Presupuesto de créditos por corrida, sin operación de recarga | `createBudget` |
| Los pesos nunca se ajustan solos: la calibración sugiere, Franco aprueba, sube la versión | `calibration.js`, `config.js` |

## 3. Taxonomía de señales (`taxonomy.js`)

Cada señal tiene un **tipo** y un **estado de intención**:

- **confirmed**: tipo directo escrito por la entidad (`self`) o su agente (`agent`, p. ej. un broker por su cliente).
- **reported**: tipo directo, pero lo cuenta un tercero (prensa). No es confirmada.
- **inferred**: un hecho verificable sugiere necesidad de capital; nadie la pidió.

**Directas** (requieren lenguaje de búsqueda: "looking for", "need", "anyone recommend", "busco"…): hard money, financiamiento privado, construcción, bridge, refinanciación, desarrollo, fix & flip, adquisición, CRE, terreno, preferred equity / mezz, lending partner, broker buscando lenders, inversor buscando capital para su portfolio.

**Inferidas**: adquisición anunciada, proyecto anunciado, proyecto aprobado, permiso de construcción, compra de terreno, expansión de desarrollador, nuevo multifamily, necesidad de capital declarada (capital raise, funding gap), vencimiento de préstamo, refinanciación potencial (balloon, notice of default), operación anunciada. Más las fuentes de registros públicos que ya usa el artifact de originación: hipoteca registrada (Official Records), Lis Pendens, compra cash a nombre de LLC, terminación de condominio / assessment SIRS. Inbound y referido de broker cuentan como directas.

Cada tipo define fuerza base, productos que sugiere, vida media (para el timing) y si el lead es `borrower` o `partner` (brokers / referidos).

## 4. Esquema de señal (`signal.js`)

```json
{
  "id": "…", "type": "seeking_bridge_loan", "author_relation": "self|agent|third_party",
  "entity":  { "name": "…", "kind": "developer|investor|…", "domain": "…", "profile_url": "https://…" },
  "contact": { "person": "…", "email": "…", "email_verified": true, "phone": "…" },
  "deal":    { "product": "…", "loan_amount": 0, "ltv": 0.7, "ltc": 0.85, "ltarv": 0.7, "fico": 700, "experience_exits": 3, "property_type": "sfr", "owner_occupied": false, "…": "…" },
  "location":{ "state": "FL", "county": "Miami-Dade", "city": "…" },
  "provenance": { "deal.loan_amount": { "kind": "stated" }, "deal.ltc": { "kind": "derived", "formula": "…" } },
  "event_date": "2027-06-01",
  "source":  { "provider": "monid|manual|…", "url": "https://…", "published_at": "…", "retrieved_at": "…", "raw_text": "…" },
  "evidence":{ "quote": "cita literal", "matched_pattern": "…" }
}
```

Las señales de una misma entidad (dominio, nombre normalizado o perfil) se agrupan en un **lead** (`leads.js`). Cada dato consolidado guarda de qué señal salió.

## 5. Scoring 0–100 (`scoring.js`, `config.js`)

Mantengo tus ponderaciones como base. Lo que cambié es **cómo se gana cada punto**, para que sea auditable y no premie datos que no tenemos.

| Factor | Máx | Cómo se calcula |
|---|---|---|
| Intención real | 35 | fuerza del tipo × quién lo escribió (self 1.0, agent 0.9, tercero 0.7). Inferidas con tope de 75% (≈26 pts). +10% por cada fuente independiente adicional (dominio distinto), máx. +20%. |
| Lending criteria | 25 | match contra el **box directo de Delta** (lending-matrix) y **cada programa** de lenders: califica en el box directo o en un lender con relación activa (Alto, RCN, Roc) 25 · califica 22 · revisar 14 · revisar sin números 9 · sin credit box 6 · no califica 0 (con el límite que rompe y el programa más cercano). |
| Ubicación | 15 | Florida 15. Otro estado donde opera al menos un lender partner documentado 8 (decisión de Franco: `florida_plus`); sin lender partner 0. Desconocida 0. Modos `florida_only` y `national` quedan disponibles por config. |
| Timing | 10 | señales de publicación: decaimiento exponencial con vida media por tipo (14–90 días). Vencimientos: ventana a futuro alineada con el ICP (0–6 meses = 10; 6–12 = 7; 12–24 = 4; vencido hace <3 meses = 5, posible rescue). |
| Tamaño | 10 | banda sobre loan amount alineada con el ICP: <75K 1 · 75–500K 5 · 500K–5M 10 · 5–30M 8 · >30M 3 (mínimo directo $500K, decisión de Franco). Sin monto: 3. Si solo hay costo o precio, se estima y se marca "estimado" (nunca se usa para criterios). |
| Contacto | 5 | canal verificado 5 · email/teléfono sin verificar 4 · persona con perfil 3 · solo empresa 2 · anónimo 1. |

**Gates y topes** (se muestran con su motivo):
- Owner-occupied → **Excluded** (Delta hace business-purpose lending; vivienda propia es préstamo de consumo).
- Sin ubicación verificada → máximo 79 (no puede ser High Priority).
- Fuera de Florida en modo `florida_only` → máximo 59 (Monitoring).

**Clasificación**: 80–100 High Priority · 60–79 Qualified for Further Research · 40–59 Monitoring · 0–39 Low Priority.

**Completitud**: % de los 100 puntos que se calcularon con datos reales (sin faltantes). Dos leads con 70 no son iguales si uno tiene 90% de completitud y otro 50%.

**Alertas** (no cambian el score, viajan al CRM): `NO_CREDIT_DECISION` cuando la evidencia viene de un proveedor cuyos términos prohíben usarla para decidir crédito (Monid ToS 3.3(e)); borrower persona física (Delta presta a LLC/corp).

**Auditoría**: cada score guarda `scoring_version`, `config_hash` (hash de la config exacta), `criteria_source`, `scored_at`, el desglose por factor con sus inputs y la evidencia con URL.

## 6. Mejoras respecto del esquema inicial y por qué

1. **Criterios = programas de lenders, no una matriz única.** Delta coloca deals en Alto, RCN, Roc, Hera, Arion y otros. "Compatible" significa que entra en al menos un programa, y el lead hereda el mejor match con el motivo. Se premia más el match en un lender con relación activa porque es el que realmente se puede cerrar.
2. **Tope para señales inferidas.** Un permiso de construcción no es un pedido de préstamo. Sin tope, un lead inferido con buenos datos llegaba a High Priority sin que nadie haya pedido capital.
3. **Corroboración.** Dos fuentes independientes sobre la misma entidad (post + permiso) valen más que una.
4. **Timing por tipo.** Un post de fix & flip envejece en semanas; un vencimiento de préstamo es mejor cuando está a 3–12 meses, no cuando es "reciente".
5. **Datos faltantes no son ceros ni puntos gratis.** Reciben un valor neutral bajo y se listan, para que el equipo sepa qué preguntar.
6. **Topes duros visibles.** Ubicación desconocida y fuera de footprint limitan el tier en vez de esconderse en un número.
7. **Calibración con resultados.** Los leads que pasan a Deal Command guardan su snapshot de score. `calibrationReport` mide conversión por tier y qué factores separan los deals que avanzan; con menos de 20 resultados no sugiere cambios.

## 7. Proveedores (`providers/`)

Interfaz común: `{ name, kind: "signals"|"market_intel", fetchRaw(query, ctx), normalize(raw) }`.

- `manual`: señales cargadas por un analista o exportadas de otro sistema. Si no traen tipo, se clasifican desde el texto crudo y la cita se toma literal.
- `monid`: contrato fijado, **sin implementar**. El diseño completo del adapter está en `/mnt/project-files/signal-providers/provider-adapter.ts` (otra línea de trabajo). Cada señal de Monid tiene que llevar `license` con `prohibited_uses: ["credit_decision"]` (`MONID_LICENSE`). No hace llamadas.
- Cualquier proveedor puede adjuntar `license { basis, prohibited_uses, terms_ref }`; el score devuelve la unión en `prohibited_uses`.
- Whop Trends entraría como `market_intel`: alimenta research, nunca leads.

## 8. Criterios (`criteria/`)

- `lending-matrix.js`: box directo de Delta desde `lending-matrix.json` de la auditoría Versión aprobada por Franco el 30/11/2026: `criteria-data/lending-matrix.2026-11-30-approved.json` (default del CLI). Box directo: bridge purchase/refi 70% LTV, cash-out 65%, land 60%, fix & flip 70% ARV, construcción 75% LTC / 65% as-complete, mínimo $500K (debajo no entra al box directo, pero puede calificar vía lender), solo FL, LLC/corp, owner-occupied excluido. Más leverage solo vía Alto (construcción 85% LTC / 70% LTARV). Pricing, plazo 12–36 meses, prepago y fees quedan en el JSON como referencia; no entran al score. La versión provisoria (`lending-matrix.2026-11-30.json`) se conserva para auditar scores viejos.
- `lenders-json.js`: adaptador de `lenders.json` (fuente de verdad). El esquema real todavía no se verificó: el mapeo es defensivo, aplica los límites de Florida si el programa los publica y reporta campos no reconocidos.
- `seed-programs.js`: **provisorio**, tomado del índice de la skill de lender programs (24/11/2026). Solo límites publicados; el resto `null`. Un programa sin leverage publicado nunca pasa de "revisar".

## 9. Integración

### 9.1 Artifact "Delta Bridge Origination" (principal)

`originationWrites(items, existingIds)` (o `npm run signals -- origination señales.json --existing ids.json`) devuelve las escrituras para la colección `signals`: `address, party, detail, sourceUrl, type, county, recordedDate, score, status` (los campos que el artifact ya muestra; `type` usa sus etiquetas: Lis Pendens, Building Permit, Maturing Loan…), más `scoreBreakdown`, `tier`, `intentStatus`, `criteriaStatus`, `flags`, `prohibitedUses`, `evidence`, `scoringVersion`, `configHash`. Un doc nuevo entra como "Nueva"; uno existente se actualiza sin tocar `status` ni `leadId`. Ids deterministas (`se-…`), así una corrida repetida no duplica.

Nota: el artifact pinta el score en verde desde 75 y ámbar desde 50; este motor usa 80/60/40. Conviene alinearlo cuando se agregue el desglose a la UI.

### 9.2 Deal Command

Deal Command no tiene backend (localStorage) y su Importar reemplaza todo. Flujo seguro:

1. En Deal Command: **↓ Exportar** (backup).
2. `npm run signals -- merge señales.json deal-command-AAAA-MM-DD.json > merged.json`
3. En Deal Command: **↑ Importar** `merged.json`.

El merge conserva todos los deals y facturas existentes, agrega solo High Priority y Qualified como "Lead / Prospecto", no duplica, deja `amount` (fee) en 0 y `loanAmount` solo si la fuente lo declara, y escribe el desglose y las URLs en Notas.

## 10. Uso

```bash
npm run test:signals
npm run signals -- score signal-engine/examples/signals.sample.json --now 2026-11-30
npm run signals -- score señales.json --lenders lenders.json --json
```

## 11. Pendiente

- Cargar `lenders.json` real y revisar el informe de campos sin mapear.
- Que el agente semanal del artifact use este motor y que el artifact muestre el desglose (hoy solo muestra el número).
- Arreglar la fuente `miami_dade_sales` del agente (última corrida 16/11 falló con API 400 en `outFields`).
- Implementar el adaptador del proveedor elegido (Monid u otro) cuando esté evaluado.
- Validar con resultados reales si $500K–5M es el sweet spot (calibración).
- Juntar ≥20 resultados para la primera calibración.
