im done te muestra cuáles de tus sesiones de Paseo están terminadas de verdad y luego las archiva junto con su espacio de trabajo desde una sola tarjeta con casillas. La tarjeta enumera esta sesión, sus subagentes, las otras sesiones del espacio de trabajo y el propio espacio de trabajo; unas reglas fijas apartan lo que sigue ocupado o a la espera, y la IA lee el último turno de las sesiones que las superan e indica si el trabajo está terminado.

## Cómo funciona

Abre la tarjeta con la etiqueta «im done» que está sobre el campo de mensaje, con ⌘⇧. en macOS (Ctrl+Shift+. en Windows y Linux) o con «Abrir im done» en el Centro de comandos. Se despliega al final del chat. En el navegador y en la app de escritorio, al abrirla con el teclado o desde el Centro de comandos el foco queda en Archivar, así que Enter lo pulsa. Escape pliega la tarjeta y conserva el texto que hayas escrito.

La tarjeta aplica primero unas reglas fijas y después pregunta a la IA por esta sesión y por las otras sesiones que las superan. Los subagentes no se leen.

- Esta sesión siempre empieza marcada. La línea bajo el título indica si parece terminada. Esa línea solo avisa: nunca impide archivar.
- Un subagente va con su sesión, porque Paseo lo archiva junto con ella. Queda marcado y bloqueado mientras su sesión esté marcada. Un subagente abierto en una pestaña propia se elige por separado.
- Otra sesión empieza sin marcar cuando sigue trabajando (un turno en curso, mensajes en cola, trabajo en segundo plano o agentes a los que espera), espera un permiso, se detuvo por un error, conversaste con ella hoy o su espacio de trabajo tiene un pull request abierto. También empieza sin marcar cuando su último turno no terminó, su última respuesta te pregunta algo o dice que espera una revisión, o le dijiste que esperara. Las demás empiezan marcadas solo cuando la IA dice que están terminadas.
- El espacio de trabajo empieza marcado solo si es un worktree, no está fijado, no tiene latido ni un pull request abierto y todas sus sesiones se dieron por terminadas. Un subagente no se lee, así que basta con que no tenga trabajo en curso ni errores.

### Archivar

Una pulsación archiva lo marcado. Hace falta una segunda pulsación en menos de 5 segundos cuando se incluye el espacio de trabajo, cuando algo marcado sigue trabajando o no se dio por terminado, o cuando el campo de mensaje de esta sesión tiene texto sin enviar. El botón dice cuál es el caso. Mientras la IA aún lee esta sesión, basta una pulsación para archivarla. Archivar una sesión que sigue trabajando detiene su turno actual. Si algo marcado cambió después de leer la lista, no se archiva nada y la lista se vuelve a leer.

Archivar el espacio de trabajo archiva todas sus sesiones y cierra sus terminales. Paseo elimina la carpeta de un worktree que él creó y conserva la rama; cualquier otra carpeta se conserva. La fila del espacio de trabajo dice cuál es el caso y enumera las terminales abiertas, los cambios no confirmados y los commits sin enviar.

im done nunca fuerza el archivado de tus sesiones ni de tu espacio de trabajo. Si Paseo u otro plugin avisa al archivar el espacio de trabajo, o ese archivado falla, la tarjeta muestra el motivo y ofrece «Archivar solo las sesiones».

Una sesión archivada vuelve cuando le envías un mensaje. Un espacio de trabajo archivado se puede restaurar desde Archivados en la app de escritorio.

### Eliminar

«Eliminar…» abre un paso aparte para borrar sesiones para siempre. Esta sesión empieza seleccionada solo si se dio por terminada; las demás las eliges tú. No se puede eliminar una sesión con trabajo en curso. Eliminar siempre requiere dos pulsaciones y no se puede deshacer. Aquí no se pueden eliminar espacios de trabajo ni proyectos.

## Requisitos

- Paseo 0.22.0 o posterior.
- Para la valoración de la IA, un proveedor que esté listo en Paseo. Se usa primero Claude. Sin un proveedor utilizable, la tarjeta sigue funcionando y las otras sesiones empiezan sin marcar.
- Para eliminar, el comando `paseo` en el equipo que ejecuta el daemon. Sin él, «Eliminar…» está desactivado.

## Ajustes

Ajustes > Plugins > im done:

- Filas de la tarjeta: «Esta sesión», «Sus subagentes», «Otras sesiones del espacio de trabajo» y «El espacio de trabajo». Una fila oculta se archiva igualmente con la fila que la contiene, y esa fila lo indica.
- «Valorar esta sesión»: al desactivarlo, esta sesión no se lee y solo avisa el trabajo en curso. La fila del espacio de trabajo la da entonces por terminada salvo que quede trabajo en curso.

## Qué lee la IA y adónde va

Al abrir la tarjeta se inicia un agente en segundo plano si hay alguna sesión que leer. De cada sesión recibe el título, el final de tu último mensaje (hasta 400 caracteres) y el final del texto del asistente posterior (hasta 1500 caracteres), sin la salida de las herramientas. Ese texto va al proveedor que ejecuta el agente. im done no envía nada a ningún otro sitio ni escribe el contenido de las sesiones en su registro.

- Proveedor: Claude cuando está listo; si no, otro proveedor integrado que esté listo y tenga un modo de solo lectura. Codex no tiene hoy ese modo, así que no se usa, ni tampoco los proveedores añadidos a mano. Se usa el modelo pequeño del proveedor si lo tiene; si no, su modelo predeterminado. Esto consume tu cuenta en ese proveedor.
- Claude se ejecuta sin ninguna herramienta, sin servidores MCP y sin tus archivos de ajustes, así que no carga tus hooks, tus plugins ni CLAUDE.md.
- Otro proveedor se ejecuta en su modo de solo lectura y se le deniega cualquier permiso que pida. Aun así, puede que lea archivos del equipo sin preguntar.
- El agente se ejecuta en su propio espacio de trabajo en segundo plano sobre una carpeta vacía dentro de la carpeta principal de Paseo. Ese espacio de trabajo se archiva cuando llega la respuesta, cuando pliegas la tarjeta o tras 60 segundos sin respuesta.

Las valoraciones se guardan en memoria hasta que el plugin se reinicia, así que volver a abrir la tarjeta no envía a la IA una sesión sin cambios. Una lectura fallida no se guarda.

## Límites

- La IA puede equivocarse. Revisa las filas marcadas antes de archivar.
- Se leen como máximo 30 sesiones a la vez: primero esta y después las de conversación más reciente. El resto empieza sin marcar.
- Se muestran como máximo 200 sesiones. Si hay más, el espacio de trabajo nunca empieza marcado.
- Las reglas fijas para «le dijiste que esperara» y «espera una revisión» solo reconocen expresiones en inglés y coreano. En otros idiomas, solo la IA puede detectarlo.
- Mientras la IA lee, aparece en la barra lateral un espacio de trabajo llamado «im done» si tienes activado «Mostrar espacios en segundo plano».
- Un inicio de sesión de Claude que solo existe en un archivo de ajustes de Claude, como un asistente de clave de API, no está disponible para el agente lector.
- Un turno que empiece en el instante entre la última comprobación y la eliminación se detiene y se elimina con su sesión.
