# Pilar · Postulación al Mincyt

[Probar el producto](https://pilar-condominio.vercel.app) · [Código abierto en GitHub](https://github.com/mcljs/pilar-condominio) · [Registro del movimiento](https://movimientodesarrolladores.mincyt.gob.ve/)

## Selecciones sugeridas

- Categoría individual si te corresponde la autoría individual, o grupal si participó un equipo.
- Línea temática sugerida de Desarrollo de Software (con componente de Inteligencia Artificial).
- Estado sugerido de Producto Mínimo Viable funcional en producción, listo para piloto comunitario.
- Completa las horas y la duración con el tiempo trabajado. La captura muestra hasta 12 meses.

## Título del Proyecto

Pilar — Expedientes, auditoría IA y financiamiento transparente de obras comunitarias

## Resumen del Proyecto

Una comunidad necesita reponer ocho luminarias. Una oferta de USD 1.000 omite la instalación en altura y sube a USD 1.180; la alternativa cuesta USD 1.140 e incluye instalación. Con USD 300 reunidos, faltan USD 840. Pilar transforma reportes, fotos y presupuestos en un expediente auditable con comparación partida por partida, cartas de correcciones PDF con prechequeo para proveedores, auditoría autónoma con IA, colaboración sincronizada en tiempo real y una página pública de financiamiento con respaldo comunitario, tasa BCV en vivo, SMS Pago Móvil, validación API ViPPO e hitos de ejecución. Solicitamos apoyo para validar el piloto con tres comunidades venezolanas y activar la conciliación bancaria comercial. Demo: https://pilar-condominio.vercel.app · Repo: https://github.com/mcljs/pilar-condominio

## Objetivo General

Dotar a comunidades, juntas y equipos técnicos venezolanos de una plataforma abierta con inteligencia artificial y trazabilidad financiera para documentar obras, auditar presupuestos sin costos ocultos, obtener respaldo comunitario y rendir cuentas de forma transparente ante vecinos y entes financiadores.

## Objetivos Específicos

1. Unificar reportes con fotos, acuerdos, presupuestos PDF/WhatsApp y comparación numérica de requisitos con citas de página y línea.
2. Emitir cartas de correcciones PDF con portal de revisión previa (/prechequeo), respuestas importables y seguimiento Antes vs. Ahora entre rondas.
3. Ejecutar auditorías autónomas con IA para detectar costos ocultos y contradicciones manteniendo la aprobación en manos humanas.
4. Habilitar colaboración sincronizada en equipo, páginas públicas de financiamiento (/obra) con votación de quórum, tasa BCV en vivo, SMS Pago Móvil, API ViPPO e hitos con fotos antes y después.
5. Ejecutar un piloto de 12 semanas con tres comunidades venezolanas para medir reducción de tiempo, detección de omisiones y adopción real.

## Justificación

Las obras comunitarias suelen coordinarse entre chats dispersos y cotizaciones incompletas que excluyen traslado, instalación o pruebas, generando sobrecostos y desconfianza. Pilar aporta rigor documental, auditoría IA y transparencia pública en vivo sobre fondos, respaldo vecinal e hitos, facilitando el acceso a financiamiento institucional y aportes solidarios.

## Descripción Técnica del Proyecto

Aplicación web en React 19, TypeScript, TanStack Router y Vite desplegada en Vercel con funciones serverless (/api/sync, /api/ai, /api/finance). Usa Vercel Blob privado con control optimista (ETag) para colaboración en tiempo real, presencia y páginas públicas (/obra) con votos y reportes de aportes sin exponer recibos privados. Integra IA autónoma vía Vercel AI Gateway (Gemini 2.5 Flash) y soporte multi-proveedor (Gemini, OpenAI, Anthropic, BYOK) con validación Zod. Incorpora PDF.js y pdf-lib para cartas de correcciones y respuestas con adjuntos JSON embebidos, actas y fichas financieras. Integra tasa oficial BCV en vivo, borradores SMS Pago Móvil (Banesco 2846 y Mercantil 24024) y API ViPPO Cobro Móvil. Incluye servidor MCP en Node.js con 32 herramientas y suite automatizada (pruebas unitarias y Playwright E2E).

---

## Guion de dos minutos para el jurado

1. Abre **Alumbrado de una calle** en [pilar-condominio.vercel.app](https://pilar-condominio.vercel.app) y despliega **Comparar partida por partida**: el sistema detecta automáticamente la diferencia numérica (`6 meses frente a un mínimo de 12`).
2. Pulsa **Auditar expediente** en **Análisis autónomo con IA** para ver el diagnóstico en vivo con Gemini 2.5 Flash (nivel de riesgo, hallazgos y preguntas por proveedor).
3. Entra a **Revisar alcance → Carta y seguimiento**, emite la **Carta de correcciones PDF**, cárgala en `/prechequeo` como proveedor para revisar citas línea por línea y devuelve el **PDF de respuesta** que se importa en un clic en **Actualizar oferta**.
4. En **Fondos**, consulta la **tasa BCV en vivo**; en **Propuesta**, activa **Colaborar** y habilita la **Página pública de apoyo (`/obra`)** para mostrar el termómetro de recaudación, la votación de quórum, el SMS Pago Móvil, la validación ViPPO, los hitos y el **Acta de aprobación PDF**.

## Uso propuesto del financiamiento (piloto de 12 semanas)

- **Semanas 1 a 3:** Convocar tres comunidades venezolanas (condominios o sectores comunitarios), documentar casos reales anonimizados y medir el tiempo base con sus herramientas actuales.
- **Semanas 4 a 8:** Activar cuentas con autenticación formal por roles (Coordinación, Tesorería, Contraloría, Vecino), afiliar credenciales bancarias comerciales de ViPPO en producción y endurecer auditoría de acceso.
- **Semanas 9 a 12:** Ejecutar obras reales con página pública `/obra`, rendición por hitos antes/después y entregar informe de impacto, manual operativo y código abierto.

Metas del piloto: reducir en 30 % la mediana del tiempo de preparación de expedientes, detectar al menos 1 omisión relevante por obra antes de contratar y lograr conciliación exacta al centavo en el 100 % de los repartos.
