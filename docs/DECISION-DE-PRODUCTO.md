# De la solicitud de obra a la revisión de una oferta

Revisión del 19 de diciembre de 2026.

## Qué aprendimos de CrossBeam

El [repositorio de Michael Brown](https://github.com/mikeOnBreeze/cc-crossbeam#history-claude-code-hackathon-feb-2026) se identifica como la versión del hackathon de febrero. El producto actual ha ampliado su cobertura. En la [demostración local del repositorio](https://github.com/mikeOnBreeze/cc-crossbeam/blob/main/DEMO.md) el contratista aporta planos y observaciones. El sistema organiza los hallazgos, pregunta por lo que falta y genera un paquete de respuesta. El [formulario del contratista](https://github.com/mikeOnBreeze/cc-crossbeam/blob/main/frontend/components/contractor-questions-form.tsx) conserva respuestas y permite pasar a generación.

En la revisión visual del [video original](https://www.youtube.com/watch?v=jHwBkFSvyk0) se observaron las correcciones a los 46 segundos, los planos al minuto, las preguntas alrededor de [1 min 17 s](https://youtu.be/jHwBkFSvyk0?t=77) y la comparación con la revisión municipal aproximadamente en [2 min 03 s](https://youtu.be/jHwBkFSvyk0?t=123). Se revisaron fotogramas sin audio. La [web actual](https://www.crossbeam-permits.com/) presenta la revisión por personas antes de entregar documentos y la comprobación de correcciones posteriores.

Pilar adapta las dos perspectivas. La comunidad elige requisitos de un pliego, compara ofertas y prepara consultas. El proveedor abre un formulario independiente y devuelve respuestas. El equipo las incorpora, revisa la evidencia y conserva los cambios de precio entre rondas. Un asunto técnico queda en manos de un profesional. La revisión web usa reglas locales y señala las coincidencias para que una persona las verifique. El MCP permite al asistente recuperar fuentes, trabajar por versiones y pedir una decisión humana. El [manual](MCP.md) explica qué depende del cliente y qué puede resolverse localmente.

El ZIP contiene la consulta, el alcance técnico pendiente, el informe de control, las observaciones JSON y el borrador general. La ficha de financiamiento omite recibos y datos por vivienda. La comunidad puede trabajar con un presupuesto global para una calle o con porcentajes por vivienda.

## Por qué ampliar el alcance a obras comunitarias

La relevancia de un caso posterior a un sismo depende de cada inmueble y de las obras pendientes. Un producto que solo se activa ante sismos tiene menos oportunidades de uso y de validación. El mismo proceso se repite al reparar bombas, ascensores y cubiertas. [MiCondominio.com](https://micondominio.com/noticias/que-ofrece-el-mercado-asegurador-a-los-condominios-en-venezuela) identifica estas áreas entre los riesgos comunes de los edificios venezolanos. [El Estímulo](https://elestimulo.com/destacados/2023-07-13/mora-en-condominios-sube-40-familias-escogen-entre-comer-o-cuidar-su-edificio/) documentó casos de cuotas extraordinarias para ascensores e impermeabilización. Estas referencias orientan el piloto. No demuestran cuántas juntas adoptarían Pilar o cuánto pagarían.

Un verificador de permisos municipales venezolanos exigiría formularios vigentes, reglas locales versionadas, revisión de expertos y acuerdos con municipios. La comparación de reparaciones ya se puede probar con dos cotizaciones anonimizadas y una tabla de alícuotas. Esa diferencia de acceso a datos motivó la decisión de conservar el proyecto y ampliar su uso.

[Cashea describe la compra](https://www.cashea.app/centro-de-soluciones/articulo/comprar-con-cashea) mediante el titular de la cuenta y un comercio aliado. Pilar enlaza el [directorio oficial](https://www.cashea.app/tiendas) y permite simular cuotas. Una integración comercial requeriría un acuerdo aparte. No se supone que la junta pueda solicitar crédito en nombre de los propietarios.

## Validación pendiente

Propuesta de prueba moderada con juntas y vecinos que nunca hayan abierto la app. Con consentimiento, usar paquetes anonimizados equivalentes y alternar el orden entre el método habitual y Pilar.

1. Entregar dos ofertas por una misma obra, una con una exclusión. Pedir al participante que identifique el dato faltante y prepare una pregunta sin darle instrucciones sobre la pantalla.
2. Darle la respuesta del proveedor. Verificar si cambia el precio, si distingue el precio anunciado del costo completo y si puede explicar su decisión.
3. Entregar la tabla de alícuotas y solicitar el importe de una vivienda y el saldo tras un abono. Verificar la suma al centavo.
4. Pedir que comparta una propuesta sin divulgar recibos de terceros. Abrir la calculadora en otro equipo y solicitar al vecino que explique su aporte.

Registrar tiempo, abandonos, ayuda requerida, diferencias de cálculo, omisiones reales y falsas alertas. Antes de ampliar el piloto, corregir cualquier exposición de recibos, fallo de conciliación o confusión entre simulación y crédito aprobado. El indicador principal será la mediana del tiempo hasta obtener una propuesta que la junta pueda explicar correctamente.
