# Mis Proyectos · visor de programas y actividades

Sitio estático para mostrar los trabajos de la carrera desde un código QR. Cada
trabajo es un **módulo independiente**: una carpeta autocontenida dentro de
`modulos/` que se abre sola, se comparte sola y no depende de las demás.

No necesita servidor, ni compilación, ni dependencias: es HTML, CSS y JavaScript
sin librerías externas. Se puede publicar tal cual en GitHub Pages.

## Contenido actual

| Módulo | Materia | Qué incluye |
| --- | --- | --- |
| `modulos/ansiedad-infantil/` | Bases Metodológicas de la Investigación | Cartel en versión digital y el trabajo completo en 14 secciones, con gráficas y explorador de los 45 registros |

## Cómo verlo

En local, sirviendo la carpeta (el navegador bloquea la lectura de los JSON si
se abre con doble clic):

```bash
python3 -m http.server 8000
# luego abre http://localhost:8000
```

Publicado: sube el repositorio y activa GitHub Pages sobre la rama que uses. La
dirección resultante es la que hay que poner en el generador de códigos QR.

## Estructura

```
index.html                 Visor principal: catálogo de módulos y generador de QR
datos/catalogo.json        Lista de módulos que aparecen en el visor
assets/
  css/base.css             Sistema visual compartido (colores, tipografía, tablas)
  css/visor.css            Estilos propios del visor principal
  js/qr.js                 Generador de códigos QR, sin dependencias
  js/qr-panel.js           Panel reutilizable de QR (vista, descarga, impresión)
  js/visor.js              Arma el catálogo del visor principal
modulos/
  ansiedad-infantil/       Un módulo autocontenido
    index.html             Visor del módulo con menú por secciones
    cartel.html            El cartel a página completa
    contenido.js           Texto del trabajo, separado de la presentación
    graficas.js            Gráficas en SVG
    modulo.js              Arma las secciones, el explorador y el QR
    cartel.js / cartel.css / modulo.css
    datos/estudio.json     Datos del estudio ya procesados
herramientas/
  exportar_datos.py        Regenera datos/estudio.json desde el Excel original
  validar_qr.py            Comprueba el generador de QR contra una implementación de referencia
```

## Agregar otro trabajo

1. Crea la carpeta `modulos/<id-del-modulo>/` con su propio `index.html`.
   Lo más rápido es copiar `modulos/ansiedad-infantil/` y sustituir el contenido.
2. Enlaza el sistema visual compartido para que herede colores y tipografía:

   ```html
   <link rel="stylesheet" href="../../assets/css/base.css">
   ```

3. Si quieres el código QR dentro del módulo, incluye:

   ```html
   <script src="../../assets/js/qr.js"></script>
   <script src="../../assets/js/qr-panel.js"></script>
   <script>
     PanelQR.montar(document.getElementById('mi-caja'), {
       url: location.href.split('#')[0],
       nombre: 'qr-mi-modulo'
     });
   </script>
   ```

4. Registra el módulo en `datos/catalogo.json`, dentro del arreglo `modulos`:

   ```json
   {
     "id": "mi-modulo",
     "ruta": "modulos/mi-modulo/",
     "titulo": "Título del trabajo",
     "subtitulo": "Una línea que lo describa",
     "materia": "Nombre de la materia",
     "tipo": "Cartel de investigación",
     "periodo": "enero–mayo 2027",
     "institucion": "Universidad del Valle de México",
     "resumen": "Dos o tres líneas sobre el trabajo.",
     "dato": { "valor": "n = 60", "leyenda": "participantes" },
     "publicado": true,
     "accesos": [{ "etiqueta": "Resultados", "ancla": "#resultados" }]
   }
   ```

   El visor y el generador de QR lo recogen solos. `"publicado": false` lo deja
   oculto mientras se trabaja en él.

## El generador de códigos QR

`assets/js/qr.js` implementa la codificación completa de ISO/IEC 18004 en modo
byte (UTF-8): versiones 1 a 40, los cuatro niveles de corrección de errores y la
selección automática de máscara. No usa red ni servicios externos, así que
funciona sin conexión y ninguna dirección sale del navegador.

```js
const modulos = QR.generar('https://ejemplo.mx', { nivel: 'M' });
QR.aSVG(modulos, { modulo: 8, margen: 4 });   // cadena SVG
QR.aCanvas(modulos, canvas, { modulo: 20 });  // dibuja en un canvas
```

Para comprobarlo:

```bash
pip install qrcode opencv-python-headless numpy
python3 herramientas/validar_qr.py
```

La prueba compara la matriz de módulos contra la librería `qrcode` de Python en
las 40 versiones × 4 niveles × 8 máscaras (1272 matrices) y además decodifica los
códigos generados con OpenCV para confirmar que se leen.

Sobre la máscara automática: esta implementación puntúa el símbolo completo, con
la información de formato ya escrita, como indica el estándar; la librería de
Python la puntúa en blanco. Por eso la máscara elegida puede diferir —ambas
producen códigos válidos— y la comparación se hace forzando cada máscara.

## Los datos del módulo de ansiedad

`modulos/ansiedad-infantil/datos/estudio.json` se genera desde el libro de Excel
del estudio con `herramientas/exportar_datos.py`. El script revierte las
conversiones automáticas de Excel (varias edades y bandas de edad quedaron
guardadas como fechas), recalcula desde los 45 registros todos los agregados
—medias, desviaciones, distribución por nivel, perfil por banda, matriz de
correlaciones y prueba t de Welch— y comprueba que coincidan con lo que reporta
el libro.

```bash
pip install openpyxl
python3 herramientas/exportar_datos.py   # ajusta la ruta SRC al Excel de origen
```

La base está anonimizada: los menores figuran con nombres ficticios y los
aplicadores están codificados.
