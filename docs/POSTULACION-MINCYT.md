# Pilar · Postulación al Mincyt

[Probar el producto](https://pilar-condominio.vercel.app) · [Registro del movimiento](https://movimientodesarrolladores.mincyt.gob.ve/)

## Selecciones sugeridas

- Categoría individual si te corresponde la autoría individual, o grupal si participó un equipo.
- Línea temática sugerida de Desarrollo de Software.
- Estado sugerido de Producto Mínimo Viable por el recorrido completo para una comunidad con un operador. Falta validación de campo.
- Completa las horas y la duración con el tiempo trabajado. La captura muestra hasta 12 meses. El piloto propuesto es trabajo futuro.

## Título del Proyecto

Pilar — Expedientes y financiamiento de obras comunitarias

## Resumen del Proyecto

Una comunidad necesita reponer ocho luminarias. La oferta de USD 1.000 excluye la instalación en altura. Al confirmar ese costo sube a USD 1.180. La otra oferta incluye la instalación por USD 1.140. Con USD 300 ya reunidos, faltan USD 840. Este ejemplo ilustra cómo Pilar convierte reportes, acuerdos y cotizaciones en una propuesta de obra verificable. El equipo compara partidas, consulta al proveedor con un formulario y revisa qué cambió en cada versión. Una ficha PDF resume los fondos necesarios y los respaldos pendientes sin divulgar recibos individuales. Las comunidades pueden usar un fondo común o calcular aportes por vivienda. Se solicita apoyo para validar el producto con comunidades venezolanas, incorporar trabajo colaborativo y medir si reduce el tiempo de preparación y detecta gastos omitidos. Demo en https://pilar-condominio.vercel.app

## Objetivo General

Facilitar que las comunidades venezolanas documenten obras, comparen presupuestos con criterios comunes y presenten solicitudes de apoyo con montos explicables y evidencia organizada.

## Objetivos Específicos

1. Organizar reportes, fotografías, acuerdos y presupuestos recibidos por mensajes o PDF con texto.
2. Contrastar las ofertas con el alcance solicitado y distinguir los asuntos que requieren al proveedor, al equipo o a un profesional.
3. Registrar respuestas y comparar sucesivas versiones con referencias a la fuente y una revisión humana.
4. Calcular la brecha de fondos, distribuir aportes cuando corresponda y simular cuotas de materiales.
5. Validar el MVP con tres comunidades por convocar. Medir el tiempo de preparación, los gastos omitidos detectados y la comprensión de los montos.

## Justificación

Los equipos comunitarios suelen recibir precios, fotos y condiciones por canales distintos. Una oferta puede excluir traslado, instalación o pruebas. Descubrirlo tarde obliga a revisar acuerdos y buscar recursos adicionales. Pilar permite documentar esas diferencias antes de contratar y explicar cuánto dinero falta para ejecutar la obra, desde mantenimiento cotidiano hasta recuperación tras una emergencia.

## Descripción Técnica del Proyecto

MVP web en React, TypeScript, TanStack Router y Vite, desplegado en Vercel. PDF.js extrae texto en el dispositivo. Reglas locales detectan importes y posibles exclusiones. El equipo elige requisitos del pliego, revisa coincidencias y confirma las respuestas del proveedor. Zod valida los registros e IndexedDB conserva el expediente. Los cálculos usan centavos enteros. Se generan informes PDF, un ZIP de revisión y una copia JSON. El servidor MCP opcional en Node.js 24 ofrece 24 herramientas en modo de trabajo, conserva versiones y solicita decisiones humanas en clientes compatibles. La web y el MCP intercambian copias JSON. Las pruebas cubren cálculos, documentos, sesiones MCP y recorridos en Chrome. El piloto incorporará cuentas, control de acceso, respaldo y evaluación de campo. No se procesan pagos ni se otorgan créditos.

---

## Guion de un minuto para el jurado

Abre **Alumbrado de una calle** y despliega **Comparar partida por partida**. La comunidad pidió una garantía mínima de doce meses. Compara las dos ofertas. Pulsa **Luz del Norte** y **Comparar versiones** para ver cómo la instalación en altura cambia el costo de USD 1.000 a USD 1.180.

Vuelve a **Revisar puntos** y selecciona **Red Solar**. El precio de USD 1.140 incluye instalación. La vigencia sigue pendiente y las protecciones requieren revisión técnica. En **Consultar al proveedor**, abre el formulario sin enviar el mensaje.

Pulsa **Continuar con Red Solar**. Con USD 300 registrados, faltan USD 840. Abre **Preparar propuesta** y descarga la ficha PDF. Explica qué falta por confirmar antes de solicitar apoyo. Las cifras pertenecen al ejemplo ficticio.

## Uso propuesto del financiamiento

- Semanas 1 a 3. Convocar a tres comunidades y acordar consentimiento, responsabilidades y manejo de datos. Medir cuánto tardan en resolver un caso anonimizado con sus herramientas habituales.
- Semanas 4 a 8. Desarrollar cuentas, roles por proyecto, respaldo cifrado e historial de cambios. Probar el aislamiento entre comunidades y validar el reparto con alícuotas autorizadas.
- Semanas 9 a 12. Comparar el proceso anterior con Pilar en casos equivalentes. Entregar la evaluación, el manual operativo y una versión piloto para varias personas.

Metas propuestas para el piloto. Reducir en 30 % la mediana del tiempo de preparación, lograr que 8 de cada 10 participantes expliquen su aporte sin ayuda y conciliar todos los repartos al centavo. Se registrarán también las omisiones que el sistema deja pasar y sus falsas alertas. Las metas aún no se han medido.

Los ejemplos son ficticios. El financiamiento solicitado se destinaría al desarrollo y la validación del software. Los importes de las reparaciones no son el presupuesto del proyecto.
