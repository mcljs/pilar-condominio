# Pilar · Expedientes de obras comunitarias

[Aplicación](https://pilar-condominio.vercel.app) · [Ficha de ejemplo](docs/Pilar-ficha-alumbrado.pdf) · [Manual del MCP](docs/MCP.md) · [Postulación](docs/POSTULACION-MINCYT.md) · [Propuesta de piloto](docs/Pilar-propuesta.pdf)

Pilar organiza una obra desde el primer reporte hasta la propuesta de financiamiento. Contrasta presupuestos con requisitos del equipo, separa preguntas al proveedor de asuntos técnicos y conserva el historial de las correcciones. Una comunidad puede trabajar con un fondo global o estimar el aporte de cada vivienda.

## Probar en un minuto

1. Entra en **Alumbrado de una calle**. Abre **Comparar partida por partida** y busca la garantía exigida de doce meses.
2. Pulsa **Luz del Norte → Comparar versiones**. Al incluir la instalación en altura, el total sube de USD 1.000 a USD 1.180.
3. Vuelve a **Revisar puntos** y selecciona **Red Solar**. La vigencia corresponde al proveedor, la revisión de protecciones al especialista y la garantía mínima al equipo.
4. En **Consultar al proveedor**, prepara el enlace, abre el formulario y contesta la vigencia. Copia el bloque de respuestas y pégalo en la pantalla de la comunidad. Una respuesta queda por verificar. No modifica el costo.
5. Pulsa **Continuar con Red Solar → Preparar propuesta**. El costo es de USD 1.140 y hay USD 300 registrados. Descarga la ficha con los USD 840 por cubrir y los respaldos pendientes.

En **Bomba de agua** puedes probar el reparto. USD 920 entre 20 viviendas da USD 46 por vivienda. El enlace del vecino calcula USD 41,40 para un 4,5 %. En **Mis obras** está el ejemplo con registro sísmico de Residencias El Ávila. Los casos son ficticios y se pueden restablecer desde Configuración.

## Dos lados de la revisión

El equipo puede incorporar hasta 12 condiciones desde un acuerdo o un PDF con texto en **Requisitos de la obra**. Selecciona las líneas pertinentes. Al editar el texto pegado, las referencias se refieren a la copia editada. Las coincidencias por palabras requieren revisión humana. Las comprobaciones cubren bombas, ascensores, filtraciones, daños sísmicos, alumbrado, drenajes y obras generales.

**Revisar alcance** permite abrir cada punto, cotejar las referencias, registrar una respuesta, verificarla con respaldo o reabrir el punto. El formulario externo se genera con preguntas predefinidas, categoría y código de ronda. No incluye documentos, nombres, precios, requisitos internos ni otras ofertas. El código ayuda a vincular respuestas y no autentica al remitente. Confirma la fuente por otro canal. El proveedor devuelve el bloque por el canal acordado y el operador lo importa. No existe sincronización remota.

En **Comparar versiones** actualiza la oferta completa y confirma los importes. Los cambios crean otra ronda y conservan la anterior. En **Documentos** se genera un ZIP interno con la consulta, alcance técnico pendiente, informe, observaciones JSON y propuesta general. La ficha para solicitar apoyo se crea por separado en **Propuesta**. Revisa el nombre, la ubicación y el título de la obra antes de compartirla. El expediente completo contiene información privada.

## Cómo se revisa una oferta

El formulario acepta escritura manual, texto pegado y PDF con texto seleccionable de hasta 10 MB, 20 páginas y 24.000 caracteres. PDF.js extrae el texto en el dispositivo. No realiza OCR. Para probar el extractor pega este mensaje en Añadir presupuesto y pulsa Extraer datos.

```text
Proveedor: Hidro Norte
Materiales $780
Total $780
Plazo 3 días. Garantía de 3 meses. No incluye traslado ni instalación.
```

Confirma cada campo. Si la oferta está en bolívares o mezcla monedas, ingresa los montos convertidos a USD. Las reglas reconocen etiquetas habituales, importes, plazos y algunas fórmulas de exclusión. Pueden equivocarse y dejar fuera condiciones relevantes. Un texto sin alertas no garantiza que las ofertas sean equivalentes. Pilar prepara preguntas editables desde la tarjeta del presupuesto. Registra la respuesta y añade los costos confirmados que aún no estén incluidos en el precio base. Se conserva el texto y el historial de importes corregidos. Guarda los PDF originales aparte. La tasa opcional para mostrar equivalencias en bolívares se introduce manualmente.

## Trabajar con datos propios

Los montos se expresan en dólares estadounidenses. Si dejas en blanco el número de viviendas, el fondo se gestiona sin reparto individual. En modo provisional se reparte el total en partes iguales, distribuyendo los centavos residuales en orden. Los porcentajes mostrados son aproximados. Reemplázalos por los porcentajes acordados antes de recaudar. Puedes editar cada fila o pegar una lista desde Excel. El editor acepta una línea por unidad, por ejemplo `1A;40` y `1B;60`. Los porcentajes admiten dos decimales y deben sumar 100 %. Los importes se calculan en centavos enteros y los residuos se distribuyen por mayores restos, con desempate por orden.

Las fotos JPG, PNG o WebP de hasta 15 MB se convierten en JPEG de hasta 1400 píxeles de lado. Conserva los originales por separado. Para cargar amplitudes relativas utiliza un CSV o TXT de una sola serie a intervalos uniformes, sin cabecera, con punto decimal y hasta 5000 valores. Ejemplo en [serie de prueba](docs/senal-ejemplo.csv). La amplitud se normaliza al máximo absoluto para visualizarla. La magnitud, ubicación, estación, hora de Venezuela y profundidad son de entrada manual. El sistema no diagnostica daños ni certifica habitabilidad.

Los acuerdos se transcriben o se pegan con permiso. Compartir abre un borrador de WhatsApp con información resumida. Revisa el contenido y el destinatario antes de enviarlo. Los abonos se registran manualmente y se pueden anular con confirmación. Un cambio de presupuesto o reparto que produzca sobreabonos se rechaza. El plan de cuotas distribuye únicamente los materiales con intervalos de días relativos, sin intereses ni comisiones. No existe integración comercial con Cashea ni procesamiento de pagos.

## Datos y límites

MVP para un operador en un navegador. Los registros quedan en IndexedDB, sin cuenta, sincronización, cifrado adicional, permisos ni respaldo remoto. Evita editar en varias pestañas a la vez. Borrar el almacenamiento del sitio elimina los datos. El PDF y JSON se generan en el dispositivo. En Mis obras puedes importar una copia JSON de hasta 50 MB como un expediente independiente. El enlace de vecino codifica en su fragmento el costo, cantidad de viviendas, tasa opcional y marca de demo. Es estático, editable y no constituye una orden de pago. Revisa el mensaje antes de abrir WhatsApp. El PDF utiliza tipografía latina y puede omitir emojis. Trata los archivos exportados como privados. El ejemplo, sus proveedores, imágenes generadas, personas y mediciones son ficticios.

## Desarrollo

Usa Node.js 24 y npm. Ejecuta desde la raíz del proyecto.

```sh
npm ci
npm test
npm run build
npm run dev -- --host 127.0.0.1 --port 5193
```

Con Chrome instalado ejecuta `npm run test:guide`, `npm run test:browser` y `npm run test:revision`. Las pruebas usan perfiles temporales y cubren vistas móviles, documentos y la devolución de respuestas desde una segunda sesión. Define `URL` para cambiar de servidor y `OUT` para elegir una carpeta de salida existente. Para actualizar el material de postulación, ejecuta `OUT=docs npm run test:guide` y `node docs/preparar.mjs`.

React y TanStack Router gestionan la interfaz. Vite genera una aplicación estática para Vercel. Zod valida los registros, idb-keyval usa IndexedDB, PDF.js lee documentos, pdf-lib crea los informes y fflate genera el ZIP.

## Colaboración, IA autónoma e integración financiera real

1. **Colaboración sincronizada en equipo (`/api/sync` + Vercel Blob privado):** Desde **Colaborar** puedes publicar cualquier expediente en una sala compartida (`PIL-XXXX-XXXX`), generar enlaces de edición y de solo lectura, ver participantes conectados en vivo, conservar historial de versiones con control optimista (anti-conflictos) y recibir respuestas de proveedores directamente en la sala desde `/responder`.
2. **Análisis autónomo mediante modelos de IA (`/api/ai`):** Audita el expediente completo para detectar costos ocultos y contradicciones, extrae campos desde mensajes o PDFs desestructurados (incluso convirtiendo bolívares con la tasa activa), evalúa semánticamente los puntos de revisión y redacta propuestas ejecutivas. Admite **Google Gemini**, **OpenAI**, **Anthropic Claude**, **OpenRouter / Groq / Ollama** y **Vercel AI Gateway**, tanto por variables de entorno en Vercel como con clave propia de sesión (BYOK).
3. **Integración financiera venezolana (`/api/finance`):** Consulta en vivo la **tasa oficial del BCV**, configura la cuenta receptora de Pago Móvil de la obra, genera **borradores reales de Pago Móvil por SMS** para **Banesco (`2846`)** y **Mercantil (`24024`)**, y valida referencias bancarias mediante la **API ViPPO Cobro Móvil** (automáticamente en producción si se configuran `VIPPO_API_KEY`, `VIPPO_ACCOUNT` y `VIPPO_BRANCH_COMMERCE`, o en el entorno sandbox oficial público de ViPPO).

4. **Cartas de correcciones, verificación cruzada y portal de prechequeo (`/prechequeo`):** Similar al ciclo de CrossBeam, la comunidad emite una **Carta de correcciones PDF** numerada con citas de página y línea (`pilar-carta.json` embebido). El proveedor la carga en `/prechequeo`, revisa su cotización línea por línea antes de enviarla y descarga un **PDF de respuesta** (`pilar-respuesta.json` embebido) que se importa en un clic en **Actualizar oferta** para hacer el seguimiento **Antes vs. Ahora** en **Carta y seguimiento**. Además, los requisitos numéricos (garantía mínima en meses, plazo en días, cantidad de luminarias) se comparan automáticamente con cada cotización.
5. **Página pública de financiamiento, quórum e hitos de ejecución (`/obra`):** Desde **Propuesta** el equipo puede habilitar una página pública sin exponer recibos privados ni claves de escritura. Vecinos, donantes o instituciones ven el termómetro de recaudación en vivo (USD y Bs. BCV), las ofertas comparadas, la evidencia, el plan de hitos (antes y después), pueden registrar su **voto de respaldo** (con descarga de **Acta de aprobación PDF**) y **reportar comprobantes de aporte** que pasan a la cola de verificación de tesorería en `/recaudacion`.

## Servidor MCP

Ejecuta `npm run demo:mcp` para probar con datos ficticios un cliente y el servidor por stdio sin conectar un modelo externo. El [manual de conexión](docs/MCP.md) describe las 32 herramientas en modo de trabajo (incluyendo `emitir_carta`, `verificar_carta`, `prechequear_cotizacion`, `tasa_bcv`, `validar_pago_movil`, `analizar_con_ia`, `sincronizar_subir` y `sincronizar_bajar`) y las 17 del modo de consulta.

## Postulación

Abre [Registro-Mincyt.html](docs/Registro-Mincyt.html) en un navegador para copiar los campos. El archivo funciona localmente y no envía formularios. El guion, las metas y el alcance futuro están en [POSTULACION-MINCYT.md](docs/POSTULACION-MINCYT.md). Los importes de la obra de ejemplo son independientes del presupuesto de desarrollo del piloto.

## Investigación y piloto

[Decisión de producto, fuentes y protocolo para pruebas con juntas](docs/DECISION-DE-PRODUCTO.md). Las pruebas automatizadas y la publicación demuestran el recorrido técnico. La adopción y los resultados del piloto aún deben verificarse.
