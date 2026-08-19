/*
 * modulo.js — arma el visor del módulo: menú, secciones, gráficas,
 * explorador de datos y código QR.
 */
(function () {
  'use strict';

  var CLAVE_TEMA = 'mis-proyectos:tema';
  var C = window.CONTENIDO;
  var G = window.Graficas;
  var datos = null;

  var COLOR_NIVEL = {
    'mínimo': 'var(--escala-1)',
    'leve': 'var(--escala-2)',
    'moderado': 'var(--escala-3)',
    'marcado': 'var(--escala-5)'
  };

  // ---------- utilidades de DOM ----------
  function el(etiqueta, clase, texto) {
    var e = document.createElement(etiqueta);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function conHTML(etiqueta, clase, html) {
    var e = el(etiqueta, clase);
    e.innerHTML = html;
    return e;
  }

  function agregar(padre, hijos) {
    (Array.isArray(hijos) ? hijos : [hijos]).forEach(function (h) {
      if (h) padre.appendChild(h);
    });
    return padre;
  }

  function num(n, d) {
    if (n == null) return '—';
    return Number(n).toFixed(d == null ? 1 : d).replace('-', '−');
  }

  function tabla(columnas, filas, opciones) {
    opciones = opciones || {};
    var envoltura = el('div', 'tabla-scroll');
    var t = el('table', 'datos');
    if (opciones.titulo) t.appendChild(el('caption', null, opciones.titulo));
    var thead = el('thead');
    var tr = el('tr');
    columnas.forEach(function (c) {
      var th = el('th', c.num ? 'num' : null, c.etiqueta);
      th.scope = 'col';
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    t.appendChild(thead);

    var tbody = el('tbody');
    filas.forEach(function (fila) {
      var f = el('tr', fila.clase || null);
      columnas.forEach(function (c, i) {
        var celda = el(i === 0 ? 'th' : 'td', c.num ? 'num' : null);
        if (i === 0) celda.scope = 'row';
        var valor = fila.celdas[i];
        if (valor instanceof Node) celda.appendChild(valor);
        else celda.textContent = valor;
        f.appendChild(celda);
      });
      tbody.appendChild(f);
    });
    t.appendChild(tbody);
    envoltura.appendChild(t);

    var caja = el('div');
    caja.appendChild(envoltura);
    if (opciones.fuente) caja.appendChild(el('p', 'fuente', opciones.fuente));
    return caja;
  }

  var FUENTE = 'Fuente: elaboración propia del equipo (2026).';

  function panelGrafica(titulo, marca, contenido, fuente) {
    var panel = el('div', 'panel');
    var cabeza = el('div', 'grafica__titulo');
    cabeza.appendChild(el('h3', null, titulo));
    if (marca) cabeza.appendChild(el('span', 'grafica__marca', marca));
    panel.appendChild(cabeza);
    agregar(panel, contenido);
    if (fuente !== false) panel.appendChild(el('p', 'fuente', fuente || FUENTE));
    return panel;
  }

  function leyenda(entradas) {
    var caja = el('div', 'leyenda');
    entradas.forEach(function (e) {
      var s = el('span');
      var i = el('i');
      i.style.background = e.color;
      s.appendChild(i);
      s.appendChild(document.createTextNode(e.etiqueta));
      caja.appendChild(s);
    });
    return caja;
  }

  // ---------- secciones ----------
  function seccionCartel() {
    var cuerpo = el('div', 'bloque__cuerpo');

    var acciones = el('div', 'qr-acciones');
    var abrir = el('a', 'boton boton--principal', 'Abrir a pantalla completa');
    abrir.href = 'cartel.html';
    abrir.target = '_blank';
    abrir.rel = 'noopener';
    var imprimir = el('button', 'boton', 'Imprimir o guardar en PDF');
    imprimir.type = 'button';
    imprimir.addEventListener('click', function () {
      var v = window.open('cartel.html', '_blank');
      if (v) v.addEventListener('load', function () { v.print(); });
    });
    agregar(acciones, [abrir, imprimir]);

    var marco = el('div', 'cartel-marco');
    var iframe = document.createElement('iframe');
    iframe.src = 'cartel.html';
    iframe.title = 'Cartel del estudio en versión digital';
    iframe.loading = 'lazy';
    marco.appendChild(iframe);

    agregar(cuerpo, [
      conHTML('p', null, 'Esta es la versión digital del cartel presentado. Se adapta a la pantalla, ' +
        'permite seleccionar el texto y puede imprimirse. El resto de las secciones desarrolla lo que ' +
        'el cartel resume.'),
      acciones,
      marco
    ]);
    return cuerpo;
  }

  function seccionResumen() {
    var cuerpo = el('div', 'bloque__cuerpo');

    var hallazgo = el('div', 'hallazgo');
    agregar(hallazgo, [
      el('p', 'hallazgo__cinta', 'El hallazgo'),
      el('p', 'hallazgo__valor', C.resumen.hallazgo.valor),
      el('p', 'hallazgo__frase', C.resumen.hallazgo.frase),
      el('p', 'hallazgo__detalle', C.resumen.hallazgo.detalle)
    ]);

    var cifras = el('div', 'cifras');
    [
      { v: String(datos.meta.n), t: 'participantes de 6 a 14 años' },
      { v: num(datos.meta.edadMedia, 2), t: 'edad media (DE = ' + num(datos.meta.edadDE, 2) + ')' },
      { v: '71.1 %', t: 'en nivel mínimo o leve' },
      { v: num(datos.descriptivos[4].media, 1), t: 'media de red de apoyo (0–100)' }
    ].forEach(function (c) {
      var caja = el('div', 'cifra');
      agregar(caja, [el('b', null, c.v), el('span', null, c.t)]);
      cifras.appendChild(caja);
    });

    var palabras = el('p');
    palabras.appendChild(el('b', null, 'Palabras clave: '));
    palabras.appendChild(document.createTextNode(C.ficha.palabrasClave.join(' · ')));

    agregar(cuerpo, [
      hallazgo,
      el('p', null, C.resumen.texto),
      cifras,
      palabras
    ]);
    return cuerpo;
  }

  function seccionIntroduccion() {
    var cuerpo = el('div', 'bloque__cuerpo');
    var textos = el('div');
    C.introduccion.forEach(function (p) { textos.appendChild(el('p', null, p)); });
    cuerpo.appendChild(textos);

    var pregunta = el('div', 'destacado');
    agregar(pregunta, [
      conHTML('p', null, '<b>Pregunta de investigación</b>'),
      el('p', null, C.pregunta)
    ]);
    cuerpo.appendChild(pregunta);
    return cuerpo;
  }

  function seccionObjetivos() {
    var cuerpo = el('div', 'bloque__cuerpo');
    var general = el('div', 'panel');
    agregar(general, [el('h3', null, 'Objetivo general'), el('p', null, C.objetivos.general)]);

    var especificos = el('div', 'panel panel--plano');
    especificos.appendChild(el('h3', null, 'Objetivos específicos'));
    var lista = el('ol', 'lista-limpia');
    C.objetivos.especificos.forEach(function (o) { lista.appendChild(el('li', null, o)); });
    especificos.appendChild(lista);

    agregar(cuerpo, [general, especificos]);
    return cuerpo;
  }

  function seccionJustificacion() {
    var cuerpo = el('div', 'bloque__cuerpo');
    var textos = el('div');
    C.justificacion.parrafos.forEach(function (p) { textos.appendChild(el('p', null, p)); });

    var rejilla = el('div', 'rejilla-3');
    C.justificacion.aportes.forEach(function (a) {
      var caja = el('div', 'panel');
      agregar(caja, [el('h3', null, a.titulo), el('p', null, a.texto)]);
      rejilla.appendChild(caja);
    });

    agregar(cuerpo, [textos, rejilla]);
    return cuerpo;
  }

  function seccionMarco() {
    var cuerpo = el('div', 'bloque__cuerpo');
    C.marcoTeorico.forEach(function (cap) {
      var panel = el('div', 'panel capitulo');
      var cabeza = el('div', 'capitulo__cabeza');
      agregar(cabeza, [
        el('span', 'capitulo__num', cap.capitulo),
        el('h3', null, cap.titulo)
      ]);
      panel.appendChild(cabeza);

      cap.apartados.forEach(function (ap) {
        var detalle = el('details', 'apartado');
        var resumen = el('summary');
        resumen.appendChild(document.createTextNode(ap.titulo));
        detalle.appendChild(resumen);
        var interior = el('div', 'apartado__cuerpo');
        ap.puntos.forEach(function (p) {
          var parrafo = el('p');
          parrafo.appendChild(el('b', null, p.guia + ' '));
          parrafo.appendChild(document.createTextNode(p.texto));
          interior.appendChild(parrafo);
        });
        detalle.appendChild(interior);
        panel.appendChild(detalle);
      });
      cuerpo.appendChild(panel);
    });
    return cuerpo;
  }

  function seccionMetodo() {
    var cuerpo = el('div', 'bloque__cuerpo');
    cuerpo.appendChild(el('p', null, C.metodo.entrada));

    var rejilla = el('div', 'rejilla-2');
    C.metodo.bloques.forEach(function (b) {
      var caja = el('div', 'panel');
      agregar(caja, [el('h3', null, b.titulo), el('p', null, b.texto)]);
      rejilla.appendChild(caja);
    });
    cuerpo.appendChild(rejilla);

    // Los cinco índices
    var indices = el('div', 'panel');
    indices.appendChild(el('h3', null, 'Los cinco índices del instrumento'));
    indices.appendChild(el('p', null, 'Cada módulo del registro aporta a uno o varios índices, ' +
      'expresados en una escala continua de 0 a 100.'));
    indices.appendChild(tabla(
      [{ etiqueta: 'Índice' }, { etiqueta: 'Qué recoge' }, { etiqueta: 'n', num: true }],
      C.metodo.indices.map(function (i) {
        var d = datos.descriptivos.filter(function (x) { return x.clave === i.clave; })[0];
        return { celdas: [i.nombre, i.que, String(d.n)] };
      })
    ));
    cuerpo.appendChild(indices);

    // Cortes del nivel global
    var cortes = el('div', 'panel panel--plano');
    cortes.appendChild(el('h3', null, 'Cortes del nivel global de ansiedad'));
    cortes.appendChild(el('p', null, 'Se aplican sobre el índice de ansiedad social.'));
    var listaCortes = el('div', 'cifras');
    datos.meta.cortes.forEach(function (c) {
      var caja = el('div', 'cifra');
      var b = el('b', null, c.rango);
      b.style.fontSize = '18px';
      agregar(caja, [b, el('span', null, 'nivel ' + c.nivel)]);
      listaCortes.appendChild(caja);
    });
    cortes.appendChild(listaCortes);
    cuerpo.appendChild(cortes);

    // Componentes de la batería
    var bateria = el('div', 'panel');
    bateria.appendChild(el('h3', null, 'Componentes de la batería'));
    var lista = el('ul', 'lista-limpia');
    C.metodo.componentes.forEach(function (c) {
      var li = el('li');
      li.appendChild(el('b', null, c.nombre + '. '));
      li.appendChild(document.createTextNode(c.detalle));
      lista.appendChild(li);
    });
    bateria.appendChild(lista);
    cuerpo.appendChild(bateria);

    return cuerpo;
  }

  function seccionResultados() {
    var cuerpo = el('div', 'bloque__cuerpo');

    // 1. Medias de los cinco índices
    var mediasDatos = datos.descriptivos.map(function (d) {
      return {
        etiqueta: d.indice,
        valor: d.media,
        destacado: d.clave === 'apoyo',
        color: d.clave === 'apoyo' ? 'var(--apoyo)' : 'var(--escala-' + (d.clave === 'social' ? 4 : 3) + ')'
      };
    });
    cuerpo.appendChild(panelGrafica(
      'Medias de los cinco índices',
      'escala 0–100 · N = 45',
      [
        G.barras(mediasDatos, { titulo: 'Medias de los cinco índices' }),
        el('p', null, 'El recurso —la red de apoyo— es el índice más alto del conjunto, mientras que ' +
          'las cuatro medidas de malestar quedan por debajo del punto medio de la escala.'),
        tabla(
          [{ etiqueta: 'Índice' }, { etiqueta: 'n', num: true }, { etiqueta: 'Media', num: true },
           { etiqueta: 'DE', num: true }, { etiqueta: 'Muestra 1', num: true }, { etiqueta: 'Muestra 2', num: true }],
          datos.descriptivos.map(function (d) {
            return {
              clase: d.clave === 'apoyo' ? 'destacada' : null,
              celdas: [d.indice, String(d.n), num(d.media, 2), num(d.de, 2), num(d.mediaM1, 2), num(d.mediaM2, 2)]
            };
          }),
          { titulo: 'Descriptivos por índice' }
        )
      ]
    ));

    // 2. Distribución por nivel
    var anilloDatos = datos.distribucion.map(function (d) {
      return { etiqueta: d.nivel, valor: d.n, pct: d.pct, color: COLOR_NIVEL[d.nivel] };
    });
    cuerpo.appendChild(panelGrafica(
      'Nivel global de ansiedad',
      'N = 45',
      [
        G.anillo(anilloDatos, {
          titulo: 'Distribución por nivel global de ansiedad',
          centro: '7/10', centroPie: 'mínimo o leve'
        }),
        el('p', null, 'Siete de cada diez participantes se ubican en niveles mínimo o leve; dos casos ' +
          'alcanzan el nivel marcado.')
      ]
    ));

    // 3. Dispersión red de apoyo × dependencia
    var puntos = datos.casos.map(function (c) {
      return {
        x: c.apoyo, y: c.dependencia,
        color: c.muestra === 1 ? 'var(--escala-4)' : 'var(--vino)',
        titulo: c.banda + ' años · apoyo ' + c.apoyo + ' · dependencia ' + c.dependencia
      };
    });
    var recta = minimosCuadrados(
      datos.casos.map(function (c) { return c.apoyo; }),
      datos.casos.map(function (c) { return c.dependencia; })
    );
    cuerpo.appendChild(panelGrafica(
      'Red de apoyo × dependencia / separación',
      'r = −0.81 · N = 45',
      [
        G.dispersion(puntos, {
          titulo: 'Relación entre la red de apoyo y la dependencia o separación',
          descripcion: '45 participantes; la nube desciende de izquierda a derecha',
          ejeX: 'Red de apoyo (0–100)',
          ejeY: 'Dependencia / separación (0–100)',
          tendencia: recta
        }),
        leyenda([
          { color: 'var(--escala-4)', etiqueta: 'Muestra 1 (n = 25)' },
          { color: 'var(--vino)', etiqueta: 'Muestra 2 (n = 20)' },
          { color: 'var(--texto)', etiqueta: 'línea de tendencia' }
        ]),
        el('p', null, 'Cuanto mayor es la red de apoyo percibida, menor es la angustia ante la ' +
          'separación. Es la asociación más fuerte de todo el estudio.')
      ]
    ));

    // 4. Perfil por banda de edad
    var series = [
      { clave: 'social', nombre: 'Ansiedad social', color: 'var(--escala-4)' },
      { clave: 'dependencia', nombre: 'Dependencia / separación', color: 'var(--escala-2)' },
      { clave: 'apoyo', nombre: 'Red de apoyo', color: 'var(--apoyo)' }
    ];
    var grupos = datos.bandas.map(function (b) {
      return {
        etiqueta: b.clave === '14' ? '14 años' : b.clave + ' años',
        n: b.n,
        valores: { social: b.social, dependencia: b.dependencia, apoyo: b.apoyo }
      };
    });
    cuerpo.appendChild(panelGrafica(
      'Perfil por banda de edad',
      'medias · ambas muestras',
      [
        G.barrasAgrupadas(grupos, series, { titulo: 'Perfil por banda de edad' }),
        leyenda(series.map(function (s) { return { color: s.color, etiqueta: s.nombre }; })),
        el('p', null, 'La ansiedad social no progresa linealmente con la edad: alcanza su punto más ' +
          'alto en la banda de 8–9 años (45.3) y el más bajo en la de 10–11 (24.4).')
      ]
    ));

    // 5. Matriz de correlaciones
    var indicesMatriz = [
      { clave: 'social', nombre: 'Ansiedad social', corto: 'Social' },
      { clave: 'general', nombre: 'Ansiedad general', corto: 'General' },
      { clave: 'inatencion', nombre: 'Inatención', corto: 'Inatención' },
      { clave: 'dependencia', nombre: 'Dependencia / separación', corto: 'Dependencia' },
      { clave: 'apoyo', nombre: 'Red de apoyo', corto: 'Red de apoyo' }
    ];
    cuerpo.appendChild(panelGrafica(
      'Matriz de correlaciones',
      'Pearson · N = 45',
      [
        G.matriz(indicesMatriz, datos.correlaciones.matriz, { titulo: 'Matriz de correlaciones' }),
        leyenda([
          { color: 'var(--escala-4)', etiqueta: 'asociación positiva' },
          { color: 'var(--apoyo)', etiqueta: 'asociación negativa' }
        ]),
        tabla(
          [{ etiqueta: 'Par de índices' }, { etiqueta: 'r', num: true }, { etiqueta: 'Intensidad' }],
          datos.correlaciones.pares.slice(0, 6).map(function (p, i) {
            return {
              clase: i === 0 ? 'destacada' : null,
              celdas: [p.a + ' ~ ' + p.b, num(p.r, 2), p.intensidad]
            };
          }),
          { titulo: 'Asociaciones ordenadas por magnitud' }
        ),
        el('p', null, 'La inatención se comporta como una dimensión independiente: sus coeficientes con ' +
          'el resto de los índices van de 0.01 a 0.12.')
      ]
    ));

    // 6. Comparación entre muestras
    cuerpo.appendChild(panelGrafica(
      'Contraste entre las dos muestras',
      'prueba t de Welch',
      [
        G.comparacion(datos.comparacion.map(function (c) {
          return { etiqueta: c.indice, m1: c.mediaM1, m2: c.mediaM2, p: c.p };
        }), { titulo: 'Comparación entre las dos muestras' }),
        leyenda([
          { color: 'var(--escala-4)', etiqueta: 'Muestra 1 · 30 de julio (n = 25)' },
          { color: 'var(--vino)', etiqueta: 'Muestra 2 · 4 al 13 de agosto (n = 20)' }
        ]),
        el('p', null, 'Ningún índice difiere de forma estadísticamente detectable entre las dos ' +
          'muestras (p de 0.427 a 0.967). Con estos tamaños la prueba solo detectaría diferencias ' +
          'grandes, de modo que un «no» significa que no se halló diferencia, no que las muestras ' +
          'sean idénticas.'),
        tabla(
          [{ etiqueta: 'Muestra' }, { etiqueta: 'n', num: true }, { etiqueta: 'r red de apoyo ~ dependencia', num: true }],
          datos.correlaciones.porMuestra.map(function (m) {
            return {
              clase: m.muestra === 'Combinadas' ? 'destacada' : null,
              celdas: [m.muestra, String(m.n), num(m.r, 2)]
            };
          }),
          { titulo: 'La correlación principal se replica en ambas muestras' }
        )
      ]
    ));

    return cuerpo;
  }

  function minimosCuadrados(xs, ys) {
    var n = xs.length;
    var mx = xs.reduce(function (a, b) { return a + b; }, 0) / n;
    var my = ys.reduce(function (a, b) { return a + b; }, 0) / n;
    var sxy = 0, sxx = 0;
    for (var i = 0; i < n; i++) {
      sxy += (xs[i] - mx) * (ys[i] - my);
      sxx += (xs[i] - mx) * (xs[i] - mx);
    }
    var m = sxy / sxx;
    return { m: m, b: my - m * mx };
  }

  // ---------- explorador de datos ----------
  function seccionDatos() {
    var cuerpo = el('div', 'bloque__cuerpo');
    cuerpo.appendChild(conHTML('p', null,
      'Los 45 registros que sostienen los resultados. Los nombres son ficticios y los aplicadores ' +
      'están codificados: la base está anonimizada porque se trata de personas menores de edad. ' +
      '<b>N/E</b> marca el módulo de atención que no se aplicó (11 casos de la Muestra 1).'));

    var estado = { muestra: 'todas', banda: 'todas', nivel: 'todos', orden: 'nombre', asc: true };

    var filtros = el('div', 'filtros');

    function grupoFiltro(titulo, clave, opciones) {
      var caja = el('label', 'filtro');
      caja.appendChild(el('span', null, titulo));
      var botones = el('div', 'filtro__opciones');
      opciones.forEach(function (o) {
        var b = el('button', null, o.etiqueta);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(estado[clave] === o.valor));
        b.addEventListener('click', function () {
          estado[clave] = o.valor;
          Array.prototype.forEach.call(botones.children, function (x) {
            x.setAttribute('aria-pressed', String(x === b));
          });
          pintar();
        });
        botones.appendChild(b);
      });
      caja.appendChild(botones);
      return caja;
    }

    filtros.appendChild(grupoFiltro('Muestra', 'muestra', [
      { etiqueta: 'Todas', valor: 'todas' },
      { etiqueta: 'Muestra 1', valor: 1 },
      { etiqueta: 'Muestra 2', valor: 2 }
    ]));
    filtros.appendChild(grupoFiltro('Banda de edad', 'banda',
      [{ etiqueta: 'Todas', valor: 'todas' }].concat(datos.bandas.map(function (b) {
        return { etiqueta: b.clave, valor: b.clave };
      }))));
    filtros.appendChild(grupoFiltro('Nivel global', 'nivel',
      [{ etiqueta: 'Todos', valor: 'todos' }].concat(datos.distribucion.map(function (d) {
        return { etiqueta: d.nivel, valor: d.nivel };
      }))));

    var conteo = el('p', 'conteo-filtro');
    filtros.appendChild(conteo);

    var contenedorTabla = el('div');
    var panel = el('div', 'panel');
    agregar(panel, [filtros, contenedorTabla]);
    cuerpo.appendChild(panel);

    var COLUMNAS = [
      { etiqueta: 'Participante', clave: 'nombre' },
      { etiqueta: 'M', clave: 'muestra', num: true },
      { etiqueta: 'Edad', clave: 'edad', num: true },
      { etiqueta: 'Banda', clave: 'banda' },
      { etiqueta: 'Social', clave: 'social', num: true, barra: true },
      { etiqueta: 'General', clave: 'general', num: true, barra: true },
      { etiqueta: 'Inatención', clave: 'inatencion', num: true, barra: true },
      { etiqueta: 'Dependencia', clave: 'dependencia', num: true, barra: true },
      { etiqueta: 'Red de apoyo', clave: 'apoyo', num: true, barra: true, apoyo: true },
      { etiqueta: 'Nivel', clave: 'nivel' }
    ];

    function celdaBarra(valor, esApoyo) {
      if (valor == null) {
        var ne = el('span', null, 'N/E');
        ne.style.color = 'var(--texto-tenue)';
        return ne;
      }
      var caja = el('div');
      caja.style.display = 'flex';
      caja.style.alignItems = 'center';
      caja.style.gap = '8px';
      caja.style.justifyContent = 'flex-end';
      var n = el('span', null, String(valor));
      n.style.fontVariantNumeric = 'tabular-nums';
      n.style.minWidth = '24px';
      var barra = el('span', 'barra-celda' + (esApoyo ? ' barra-celda--apoyo' : ''));
      barra.style.width = Math.max(2, valor * 0.42) + 'px';
      agregar(caja, [n, barra]);
      return caja;
    }

    function pintar() {
      var filas = datos.casos.filter(function (c) {
        if (estado.muestra !== 'todas' && c.muestra !== estado.muestra) return false;
        if (estado.banda !== 'todas' && c.banda !== estado.banda) return false;
        if (estado.nivel !== 'todos' && c.nivel !== estado.nivel) return false;
        return true;
      });

      filas.sort(function (a, b) {
        var va = a[estado.orden], vb = b[estado.orden];
        if (va == null) return 1;
        if (vb == null) return -1;
        var cmp = typeof va === 'string' ? va.localeCompare(vb, 'es') : va - vb;
        return estado.asc ? cmp : -cmp;
      });

      conteo.textContent = filas.length + ' de ' + datos.casos.length + ' registros';

      contenedorTabla.innerHTML = '';
      var envoltura = el('div', 'tabla-scroll');
      var t = el('table', 'datos');
      var thead = el('thead');
      var tr = el('tr');
      COLUMNAS.forEach(function (c) {
        var th = el('th', c.num ? 'num' : null);
        th.scope = 'col';
        var boton = el('button', null, c.etiqueta);
        boton.type = 'button';
        boton.style.cssText = 'background:none;border:0;font:inherit;color:inherit;cursor:pointer;padding:0;' +
          'text-transform:inherit;letter-spacing:inherit';
        if (estado.orden === c.clave) {
          boton.textContent = c.etiqueta + (estado.asc ? ' ↑' : ' ↓');
          th.setAttribute('aria-sort', estado.asc ? 'ascending' : 'descending');
        }
        boton.addEventListener('click', function () {
          if (estado.orden === c.clave) estado.asc = !estado.asc;
          else { estado.orden = c.clave; estado.asc = c.num ? false : true; }
          pintar();
        });
        th.appendChild(boton);
        tr.appendChild(th);
      });
      thead.appendChild(tr);
      t.appendChild(thead);

      var tbody = el('tbody');
      filas.forEach(function (caso) {
        var f = el('tr');
        COLUMNAS.forEach(function (c, i) {
          var celda = el(i === 0 ? 'th' : 'td', c.num ? 'num' : null);
          if (i === 0) {
            celda.scope = 'row';
            celda.textContent = caso.nombre;
            celda.title = caso.observaciones || '';
          } else if (c.barra) {
            celda.appendChild(celdaBarra(caso[c.clave], c.apoyo));
          } else if (c.clave === 'nivel') {
            celda.appendChild(el('span', 'pastilla pastilla--' + quitarAcentos(caso.nivel), caso.nivel));
          } else if (c.clave === 'muestra') {
            celda.textContent = String(caso.muestra);
          } else {
            celda.textContent = caso[c.clave];
          }
          f.appendChild(celda);
        });
        tbody.appendChild(f);
      });
      t.appendChild(tbody);
      envoltura.appendChild(t);
      contenedorTabla.appendChild(envoltura);
      contenedorTabla.appendChild(el('p', 'fuente', FUENTE));
    }

    pintar();

    var descarga = el('div', 'qr-acciones');
    var btnCSV = el('button', 'boton boton--chico', 'Descargar los datos en CSV');
    btnCSV.type = 'button';
    btnCSV.addEventListener('click', function () {
      var encabezado = ['participante', 'muestra', 'edad', 'banda', 'ansiedad_social',
        'ansiedad_general', 'inatencion', 'dependencia_separacion', 'red_de_apoyo', 'nivel_global',
        'aplicador', 'fecha'];
      var lineas = [encabezado.join(',')];
      datos.casos.forEach(function (c) {
        lineas.push([
          '"' + c.nombre + '"', c.muestra, c.edad, c.banda, c.social, c.general,
          c.inatencion == null ? 'N/E' : c.inatencion, c.dependencia, c.apoyo,
          c.nivel, c.aplicador, c.fecha
        ].join(','));
      });
      var blob = new Blob(['﻿' + lineas.join('\n')], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'ansiedad-infantil-45-casos.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
    descarga.appendChild(btnCSV);
    cuerpo.appendChild(descarga);

    return cuerpo;
  }

  function quitarAcentos(s) {
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function seccionDiscusion() {
    var cuerpo = el('div', 'bloque__cuerpo');
    C.discusion.forEach(function (d) {
      var panel = el('div', 'panel');
      agregar(panel, [el('h3', null, d.titulo), el('p', null, d.texto)]);
      cuerpo.appendChild(panel);
    });
    var mensaje = el('div', 'destacado');
    agregar(mensaje, [
      conHTML('p', null, '<b>Mensaje para llevar</b>'),
      el('p', null, C.mensaje)
    ]);
    cuerpo.appendChild(mensaje);
    return cuerpo;
  }

  function seccionLimitaciones() {
    var cuerpo = el('div', 'bloque__cuerpo');
    var panel = el('div', 'panel');
    var lista = el('ul', 'lista-limpia');
    C.limitaciones.forEach(function (l) { lista.appendChild(el('li', null, l)); });
    panel.appendChild(lista);
    cuerpo.appendChild(panel);
    return cuerpo;
  }

  function seccionReferencias() {
    var cuerpo = el('div', 'bloque__cuerpo');
    var panel = el('div', 'panel');
    var lista = el('ol', 'referencias');
    C.referencias.forEach(function (r) { lista.appendChild(conHTML('li', null, r)); });
    panel.appendChild(lista);
    cuerpo.appendChild(panel);
    return cuerpo;
  }

  function seccionAnexos() {
    var cuerpo = el('div', 'bloque__cuerpo');
    cuerpo.appendChild(el('p', null,
      'Anexo 1. Tabla de especificaciones del instrumento: dimensiones, variables e indicadores que ' +
      'conforman la batería de medición aplicada en el estudio.'));
    var rejilla = el('div', 'rejilla-3');
    C.anexos.forEach(function (a) {
      var caja = el('div', 'panel');
      agregar(caja, [el('h3', null, a.titulo), el('p', null, a.texto)]);
      rejilla.appendChild(caja);
    });
    cuerpo.appendChild(rejilla);
    return cuerpo;
  }

  function seccionFicha() {
    var cuerpo = el('div', 'bloque__cuerpo');
    var panel = el('div', 'panel');
    agregar(panel, [
      el('h3', null, C.ficha.tituloDocumento),
      tabla(
        [{ etiqueta: 'Campo' }, { etiqueta: 'Detalle' }],
        [
          { celdas: ['Materia', C.ficha.materia] },
          { celdas: ['Institución', C.ficha.institucion] },
          { celdas: ['Docente', C.ficha.docente] },
          { celdas: ['Equipo', C.ficha.autores.join(', ')] },
          { celdas: ['Periodo', C.ficha.periodo] },
          { celdas: ['Muestra 1', datos.meta.nM1 + ' casos · ' + datos.meta.fechaM1] },
          { celdas: ['Muestra 2', datos.meta.nM2 + ' casos · ' + datos.meta.fechaM2] },
          { celdas: ['Aplicadores', datos.meta.aplicadores.join(', ')] }
        ]
      )
    ]);
    cuerpo.appendChild(panel);

    var qr = el('div', 'panel');
    qr.appendChild(el('h3', null, 'Código QR de este módulo'));
    qr.appendChild(el('p', null, 'Escanéalo para abrir este trabajo en cualquier teléfono. También ' +
      'puedes descargarlo para una diapositiva o un impreso.'));
    var caja = el('div');
    qr.appendChild(caja);
    cuerpo.appendChild(qr);
    if (window.PanelQR) {
      window.PanelQR.montar(caja, {
        url: window.location.href.split('#')[0],
        nombre: 'qr-ansiedad-infantil'
      });
    }
    return cuerpo;
  }

  var SECCIONES = [
    { id: 'cartel', titulo: 'El cartel', guia: 'La versión digital del cartel presentado.', arma: seccionCartel },
    { id: 'resumen', titulo: 'Resumen', guia: 'Qué se estudió y qué se encontró, en breve.', arma: seccionResumen },
    { id: 'introduccion', titulo: 'Introducción', guia: 'El problema, su magnitud y los antecedentes.', arma: seccionIntroduccion },
    { id: 'objetivos', titulo: 'Objetivos', guia: 'Qué se propuso describir el estudio.', arma: seccionObjetivos },
    { id: 'justificacion', titulo: 'Justificación', guia: 'Por qué vale la pena estudiarlo aquí.', arma: seccionJustificacion },
    { id: 'marco', titulo: 'Marco teórico', guia: 'Tres capítulos: la ansiedad, la niñez de 6 a 14 años y los ambientes lúdicos.', arma: seccionMarco },
    { id: 'metodo', titulo: 'Método', guia: 'Diseño, participantes, instrumento y análisis.', arma: seccionMetodo },
    { id: 'resultados', titulo: 'Resultados', guia: 'Los cinco índices, la distribución por nivel y las asociaciones.', arma: seccionResultados },
    { id: 'datos', titulo: 'Datos', guia: 'Los 45 registros, filtrables y ordenables.', arma: seccionDatos },
    { id: 'discusion', titulo: 'Discusión', guia: 'Qué significan los resultados y hasta dónde alcanzan.', arma: seccionDiscusion },
    { id: 'limitaciones', titulo: 'Limitaciones', guia: 'Lo que este diseño no permite afirmar.', arma: seccionLimitaciones },
    { id: 'referencias', titulo: 'Referencias', guia: 'Fuentes citadas, en formato APA.', arma: seccionReferencias },
    { id: 'anexos', titulo: 'Anexos', guia: 'Tabla de especificaciones del instrumento.', arma: seccionAnexos },
    { id: 'ficha', titulo: 'Ficha y QR', guia: 'Datos del trabajo y código para compartirlo.', arma: seccionFicha }
  ];

  // ---------- armado general ----------
  function pintarPortada() {
    document.getElementById('portada-cinta').textContent =
      C.ficha.materia + ' · ' + C.ficha.periodo;
    document.getElementById('portada-titulo').textContent = C.ficha.titulo;
    document.getElementById('portada-sub').textContent = C.ficha.subtitulo;
    document.getElementById('portada-autores').textContent = C.ficha.autores.join(' · ');
    document.getElementById('portada-docente').textContent =
      'Docente: ' + C.ficha.docente + ' · ' + C.ficha.institucion;
    document.getElementById('barra-titulo').textContent = C.ficha.titulo;
    document.getElementById('pie-texto').textContent = C.ficha.institucion;
    document.getElementById('pie-lema').textContent = C.ficha.lema;
  }

  function pintarSecciones() {
    var contenedor = document.getElementById('secciones');
    var menu = document.getElementById('menu-lista');
    contenedor.innerHTML = '';
    menu.innerHTML = '';

    SECCIONES.forEach(function (s, i) {
      var bloque = el('section', 'bloque');
      bloque.id = s.id;
      var cabeza = el('div', 'bloque__cabeza');
      agregar(cabeza, [el('span', 'bloque__num', String(i + 1)), el('h2', null, s.titulo)]);
      bloque.appendChild(cabeza);
      if (s.guia) bloque.appendChild(el('p', 'bloque__guia', s.guia));
      bloque.appendChild(s.arma());
      contenedor.appendChild(bloque);

      var li = el('li');
      var a = el('a', null, s.titulo);
      a.href = '#' + s.id;
      li.appendChild(a);
      menu.appendChild(li);
    });
    contenedor.setAttribute('aria-busy', 'false');
    activarSeguimiento();
  }

  function activarSeguimiento() {
    var enlaces = Array.prototype.slice.call(document.querySelectorAll('#menu-lista a'));
    if (!('IntersectionObserver' in window)) return;
    var visibles = {};
    var observador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) { visibles[e.target.id] = e.isIntersecting; });
      var actual = SECCIONES.filter(function (s) { return visibles[s.id]; })[0];
      enlaces.forEach(function (a) {
        a.setAttribute('aria-current', String(!!actual && a.getAttribute('href') === '#' + actual.id));
      });
    }, { rootMargin: '-74px 0px -60% 0px' });
    SECCIONES.forEach(function (s) {
      var e = document.getElementById(s.id);
      if (e) observador.observe(e);
    });
  }

  function iniciarTema() {
    var boton = document.getElementById('cambiar-tema');
    var guardado = null;
    try { guardado = localStorage.getItem(CLAVE_TEMA); } catch (e) { /* modo privado */ }
    if (guardado) document.documentElement.setAttribute('data-tema', guardado);

    function esOscuro() {
      var actual = document.documentElement.getAttribute('data-tema');
      if (actual) return actual === 'oscuro';
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    boton.setAttribute('aria-pressed', String(esOscuro()));
    boton.addEventListener('click', function () {
      var nuevo = esOscuro() ? 'claro' : 'oscuro';
      document.documentElement.setAttribute('data-tema', nuevo);
      boton.setAttribute('aria-pressed', String(nuevo === 'oscuro'));
      try { localStorage.setItem(CLAVE_TEMA, nuevo); } catch (e) { /* ignorar */ }
    });
  }

  function iniciarVentanaQR() {
    var ventana = document.getElementById('ventana-qr');
    var abrir = document.getElementById('abrir-qr');
    var cerrar = document.getElementById('cerrar-qr');
    var montado = false;

    abrir.addEventListener('click', function () {
      if (!montado && window.PanelQR) {
        window.PanelQR.montar(document.getElementById('qr-modulo'), {
          url: window.location.href.split('#')[0],
          nombre: 'qr-ansiedad-infantil'
        });
        montado = true;
      }
      if (ventana.showModal) ventana.showModal();
      else ventana.setAttribute('open', '');
    });
    cerrar.addEventListener('click', function () {
      if (ventana.close) ventana.close();
      else ventana.removeAttribute('open');
    });
    ventana.addEventListener('click', function (e) {
      if (e.target === ventana) ventana.close();
    });
  }

  function iniciar() {
    iniciarTema();
    pintarPortada();
    iniciarVentanaQR();

    fetch('datos/estudio.json', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('no se pudo leer datos/estudio.json (' + r.status + ')');
        return r.json();
      })
      .then(function (json) {
        datos = json;
        pintarSecciones();
        if (window.location.hash) {
          var destino = document.querySelector(window.location.hash);
          if (destino) destino.scrollIntoView();
        }
      })
      .catch(function (error) {
        var contenedor = document.getElementById('secciones');
        contenedor.innerHTML = '';
        var aviso = el('div', 'panel');
        agregar(aviso, [
          el('h3', null, 'No se pudieron cargar los datos'),
          el('p', null, error.message),
          el('p', null, 'Si abriste el archivo con doble clic, sírvelo con un servidor local ' +
            '(por ejemplo: python3 -m http.server) para que el navegador permita leer el JSON.')
        ]);
        contenedor.appendChild(aviso);
        contenedor.setAttribute('aria-busy', 'false');
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
