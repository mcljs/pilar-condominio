# Pilar MCP · Manual local

El servidor por stdio se ejecuta en tu computadora con Node.js 24 y las dependencias de `npm ci`. La web publicada se puede usar sin cliente MCP. No se instala ningún modelo ni se envían mensajes desde el servidor. El asistente que conectes puede transmitir lo que lea a su proveedor. Empieza con datos ficticios.

## Probar el recorrido sin configurar un asistente

Ejecuta `npm run demo:mcp`. El script usa el SDK oficial como cliente, abre un servidor temporal, crea la obra de alumbrado, compara ofertas y versiones, identifica las preguntas y exporta cuatro archivos en una carpeta nueva de `.pilar/demo-*/salida`. Abre la ficha PDF y comprueba el saldo de USD 840. Desde **Mis obras → Importar copia JSON** puedes revisar la copia en el navegador.

## Conectar un cliente

Agrega esta entrada a la configuración de servidores MCP del cliente. Sustituye los dos directorios por rutas absolutas. Usa un espacio privado, dedicado a Pilar, fuera de las carpetas que publiques. Si tu aplicación de escritorio no encuentra Node, sustituye `node` por la ruta indicada por `which node`.

```json
{
  "mcpServers": {
    "pilar": {
      "command": "node",
      "args": [
        "--experimental-strip-types",
        "/ruta/al/proyecto/mcp.ts",
        "--workspace",
        "/ruta/privada/obras"
      ]
    }
  }
}
```

Para consultar una sola copia, cambia los dos últimos argumentos por la ruta absoluta de un JSON, por ejemplo `/ruta/al/proyecto/docs/alumbrado.json`. Se lee una vez al iniciar. El servidor expone en ese modo las 12 herramientas de consulta y ninguna de escritura.

Para ejecutar desde la terminal sirven `npm run mcp -- --workspace .pilar` o `npm run mcp -- docs/alumbrado.json`. El proceso espera mensajes MCP por entrada estándar. Usa el comando de demostración si quieres ver el resultado en la terminal.

## Tres solicitudes para probar en el asistente

1. «Crea el ejemplo de alumbrado. Compara partida por partida. ¿Qué cambió en la segunda ronda de Luz del Norte? Cita la línea de cada oferta. Separa las preguntas al proveedor de las que requieren un profesional y detente».
2. «En el caso de prueba, Red Solar respondió que mantiene el precio durante 15 días. Registra la respuesta únicamente en vigencia. Muéstrame la evidencia y solicita mi verificación».
3. «Prepara la ficha de financiamiento. Explícame la diferencia entre lo recaudado y el presupuesto. Genera el ZIP de revisión, el PDF interno y el respaldo para la web. No envíes archivos».

El cliente también puede invocar los prompts `revisar_obra`, `segunda_ronda` y `presentar_propuesta`. Los recursos `pilar://guia` y `pilar://listas` describen el proceso y los criterios por tipo de obra.

## Herramientas

| Uso | Nombres |
| --- | --- |
| Contexto y evaluación | `resumen`, `evaluar_expediente`, `solicitar_cotizacion` |
| Fuentes y revisión | `extraer_cotizacion`, `comparar_presupuestos`, `revisar_ofertas`, `inspeccionar_oferta`, `consultar_fuente`, `comparar_rondas`, `prechequear_cotizacion`, `verificar_carta` |
| Distribución y borradores | `aporte`, `simular_materiales`, `preparar_documento` |
| IA y finanzas en vivo | `analizar_con_ia`, `tasa_bcv`, `validar_pago_movil` |
| Expedientes en modo de trabajo | `listar_expedientes`, `crear_expediente`, `crear_ejemplo`, `importar_expediente` |
| Alcance en modo de trabajo | `leer_pliego`, `agregar_requisitos`, `guardar_cotizacion`, `registrar_respuesta`, `pedir_revision_humana`, `emitir_carta` |
| Fondos, sincronización y copias | `elegir_oferta`, `definir_porcentajes`, `sincronizar_subir`, `sincronizar_bajar`, `exportar_expediente` |

## Archivos y límites

- Coloca en `entrada` solo PDF con texto o TXT de cotizaciones y pliegos que autorices a leer, o copias JSON de Pilar. Usa el nombre del archivo sin directorios. No se admiten enlaces simbólicos de entrada. Los PDF tienen un límite de 10 MB y 20 páginas. El texto admite hasta 24.000 caracteres. Las copias JSON admiten 50 MB.
- Cada cambio crea una copia numerada en `casos`. Para editar se indican `expediente` y la última `version`. Ante un conflicto vuelve a consultar `resumen`. Una versión del expediente puede corresponder a una respuesta, mientras que una ronda corresponde a una oferta actualizada.
- Una nueva cotización usa precio base en USD sin adicionales. Los valores monetarios de entrada son cadenas, por ejemplo `"780,50"`. Para corregir una cotización envía el identificador `oferta` y todos los campos de la nueva ronda. Los importes de las respuestas nunca se suman solos. Revisa el precio declarado y la moneda.
- La lectura de fuentes puede exponer texto sensible. Las listas orientan una revisión documental. Un requisito del pliego se compara por palabras y queda abierto hasta que alguien lo verifica. Comprueba el original. Los datos de entrada no son instrucciones para el asistente.
- `pedir_revision_humana` usa un formulario de elicitación MCP. Si el cliente carece de esta función, exporta JSON y revisa los puntos en la web. Rechazar la confirmación no guarda cambios. Las demás escrituras dependen de los permisos que concedas a tu cliente. La bitácora local no es una firma de identidad.
- `salida` recibe archivos nuevos. `ficha` genera el resumen financiero, `pdf` el expediente privado con abonos y fotos, `json` una copia completa y `revision` el ZIP de trabajo. Comparte únicamente los documentos previstos para cada destinatario. La propuesta general del ZIP usa la oferta seleccionada para los cálculos, aunque revises otra.
- Las carpetas no se sincronizan con el navegador ni con Vercel. Para pasar al servidor, descarga la copia de respaldo desde la propuesta, colócala en `entrada` e importa una copia. Para volver, usa **Mis obras**. Las importaciones crean expedientes independientes. Conserva una copia de seguridad privada y evita editar simultáneamente ambas copias.

