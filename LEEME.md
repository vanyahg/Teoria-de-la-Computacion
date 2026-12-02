# MAQUINA DE TURING

Abre `index.html` en el navegador (o ejecuta `python -m http.server 8000` en esta carpeta).

- Carga `testMT.txt` con **Elegir archivo** (o usa **Ejemplo**).
- Escribe la entrada, por ejemplo `1011`.
- Usa **Paso** o **Ejecutar**.

La página dibuja automáticamente el diagrama tipo JFLAP con estados, flechas y etiquetas. Durante la ejecución se ilumina el estado y la regla que se está usando. Si la máquina tiene muchos estados, el diagrama se acomoda en filas con separación amplia y aparece una barra para desplazarte.

Las reglas que van del mismo estado a otro comparten una sola flecha: cada transición conserva su propia etiqueta, repartida a lo largo de la flecha, para que el diagrama no se sature. Si en las reglas aparece un símbolo con otra mayúscula/minúscula que no está en `T` (por ejemplo `X` cuando `T` declara `x`), se usa el símbolo declarado.

Resultados: `1011 → 1100`, `111 → 1000`, `0 → 1`.
