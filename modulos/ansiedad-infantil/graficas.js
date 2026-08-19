/*
 * graficas.js — gráficas en SVG sin librerías externas.
 * Todas devuelven un elemento <svg> listo para insertar y usan los colores
 * definidos como variables CSS, de modo que siguen el tema claro u oscuro.
 */
window.Graficas = (function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  function nodo(etiqueta, atributos, texto) {
    var e = document.createElementNS(NS, etiqueta);
    for (var k in atributos) {
      if (Object.prototype.hasOwnProperty.call(atributos, k)) e.setAttribute(k, atributos[k]);
    }
    if (texto != null) e.textContent = texto;
    return e;
  }

  function lienzo(ancho, alto, titulo, descripcion) {
    var svg = nodo('svg', {
      viewBox: '0 0 ' + ancho + ' ' + alto,
      class: 'grafica',
      role: 'img',
      preserveAspectRatio: 'xMidYMid meet'
    });
    svg.appendChild(nodo('title', {}, titulo));
    if (descripcion) svg.appendChild(nodo('desc', {}, descripcion));
    return svg;
  }

  function texto(x, y, contenido, opciones) {
    opciones = opciones || {};
    return nodo('text', {
      x: x, y: y,
      'text-anchor': opciones.ancla || 'start',
      'font-size': opciones.tam || 12,
      'font-weight': opciones.peso || 400,
      fill: opciones.color || 'var(--texto-suave)',
      'dominant-baseline': opciones.base || 'auto'
    }, contenido);
  }

  function formato(n, decimales) {
    if (n == null) return '—';
    var d = decimales == null ? 1 : decimales;
    return Number(n).toFixed(d).replace('.', '.').replace('-', '−');
  }

  /* --- Barras horizontales: medias de los cinco índices --- */
  function barras(datos, opciones) {
    opciones = opciones || {};
    var maximo = opciones.maximo || 100;
    var altoFila = 40;
    var margenIzq = opciones.margenIzq || 168;
    var margenDer = 54;
    var ancho = 720;
    var alto = datos.length * altoFila + 18;
    var svg = lienzo(ancho, alto, opciones.titulo || 'Gráfica de barras',
      datos.map(function (d) { return d.etiqueta + ': ' + formato(d.valor); }).join('; '));
    var anchoUtil = ancho - margenIzq - margenDer;

    datos.forEach(function (d, i) {
      var y = i * altoFila + 6;
      var largo = Math.max(2, (d.valor / maximo) * anchoUtil);
      svg.appendChild(texto(margenIzq - 12, y + 15, d.etiqueta,
        { ancla: 'end', tam: 13, peso: d.destacado ? 700 : 500,
          color: d.destacado ? 'var(--rojo)' : 'var(--texto)' }));
      svg.appendChild(nodo('rect', {
        x: margenIzq, y: y + 4, width: anchoUtil, height: 20, rx: 5,
        fill: 'var(--fondo-alt)'
      }));
      svg.appendChild(nodo('rect', {
        x: margenIzq, y: y + 4, width: largo, height: 20, rx: 5,
        fill: d.color || 'var(--escala-4)'
      }));
      svg.appendChild(texto(margenIzq + anchoUtil + 10, y + 19, formato(d.valor),
        { tam: 13, peso: 700, color: 'var(--texto)' }));
    });
    return svg;
  }

  /* --- Anillo: distribución por nivel global --- */
  function anillo(datos, opciones) {
    opciones = opciones || {};
    var ancho = 420, alto = 240;
    var cx = 116, cy = 120, radio = 88, grosor = 30;
    var total = datos.reduce(function (s, d) { return s + d.valor; }, 0);
    var svg = lienzo(ancho, alto, opciones.titulo || 'Distribución',
      datos.map(function (d) { return d.etiqueta + ': ' + d.valor; }).join('; '));

    var angulo = -Math.PI / 2;
    datos.forEach(function (d) {
      var porcion = (d.valor / total) * Math.PI * 2;
      var fin = angulo + porcion;
      var largo = porcion > Math.PI ? 1 : 0;
      var re = radio, ri = radio - grosor;
      var x1 = cx + re * Math.cos(angulo), y1 = cy + re * Math.sin(angulo);
      var x2 = cx + re * Math.cos(fin), y2 = cy + re * Math.sin(fin);
      var x3 = cx + ri * Math.cos(fin), y3 = cy + ri * Math.sin(fin);
      var x4 = cx + ri * Math.cos(angulo), y4 = cy + ri * Math.sin(angulo);
      svg.appendChild(nodo('path', {
        d: 'M' + x1 + ' ' + y1 + 'A' + re + ' ' + re + ' 0 ' + largo + ' 1 ' + x2 + ' ' + y2 +
           'L' + x3 + ' ' + y3 + 'A' + ri + ' ' + ri + ' 0 ' + largo + ' 0 ' + x4 + ' ' + y4 + 'Z',
        fill: d.color,
        stroke: 'var(--superficie)',
        'stroke-width': 2
      }));
      angulo = fin;
    });

    if (opciones.centro) {
      svg.appendChild(texto(cx, cy - 2, opciones.centro,
        { ancla: 'middle', tam: 30, peso: 800, color: 'var(--rojo)' }));
      svg.appendChild(texto(cx, cy + 20, opciones.centroPie || '',
        { ancla: 'middle', tam: 11, color: 'var(--texto-tenue)' }));
    }

    datos.forEach(function (d, i) {
      var y = 42 + i * 34;
      svg.appendChild(nodo('rect', { x: 236, y: y - 10, width: 12, height: 12, rx: 3, fill: d.color }));
      svg.appendChild(texto(256, y, d.etiqueta, { tam: 13, color: 'var(--texto)' }));
      svg.appendChild(texto(ancho - 12, y, formato(d.pct, 1) + ' %',
        { ancla: 'end', tam: 13, peso: 700, color: 'var(--texto)' }));
      svg.appendChild(texto(256, y + 15, 'n = ' + d.valor, { tam: 11, color: 'var(--texto-tenue)' }));
    });
    return svg;
  }

  /* --- Dispersión con línea de tendencia --- */
  function dispersion(puntos, opciones) {
    opciones = opciones || {};
    var ancho = 640, alto = 440;
    var m = { arriba: 18, derecha: 18, abajo: 54, izquierda: 58 };
    var anchoUtil = ancho - m.izquierda - m.derecha;
    var altoUtil = alto - m.arriba - m.abajo;
    var svg = lienzo(ancho, alto, opciones.titulo || 'Dispersión',
      opciones.descripcion || (puntos.length + ' participantes'));

    function ex(v) { return m.izquierda + (v / 100) * anchoUtil; }
    function ey(v) { return m.arriba + altoUtil - (v / 100) * altoUtil; }

    [0, 25, 50, 75, 100].forEach(function (v) {
      svg.appendChild(nodo('line', {
        x1: ex(v), y1: m.arriba, x2: ex(v), y2: m.arriba + altoUtil,
        stroke: 'var(--borde)', 'stroke-width': 1
      }));
      svg.appendChild(nodo('line', {
        x1: m.izquierda, y1: ey(v), x2: m.izquierda + anchoUtil, y2: ey(v),
        stroke: 'var(--borde)', 'stroke-width': 1
      }));
      svg.appendChild(texto(ex(v), alto - 32, String(v), { ancla: 'middle', tam: 11, color: 'var(--texto-tenue)' }));
      svg.appendChild(texto(m.izquierda - 8, ey(v) + 4, String(v), { ancla: 'end', tam: 11, color: 'var(--texto-tenue)' }));
    });

    svg.appendChild(texto(m.izquierda + anchoUtil / 2, alto - 10,
      opciones.ejeX || 'Eje X', { ancla: 'middle', tam: 12.5, peso: 600, color: 'var(--texto)' }));
    var etiquetaY = texto(0, 0, opciones.ejeY || 'Eje Y',
      { ancla: 'middle', tam: 12.5, peso: 600, color: 'var(--texto)' });
    etiquetaY.setAttribute('transform', 'translate(16,' + (m.arriba + altoUtil / 2) + ') rotate(-90)');
    svg.appendChild(etiquetaY);

    if (opciones.tendencia) {
      var t = opciones.tendencia; // { m, b } en unidades de los datos
      var x0 = 0, x1 = 100;
      var y0 = t.m * x0 + t.b, y1 = t.m * x1 + t.b;
      // Recorta la recta al área visible.
      if (y0 > 100) { x0 = (100 - t.b) / t.m; y0 = 100; }
      if (y0 < 0) { x0 = -t.b / t.m; y0 = 0; }
      if (y1 > 100) { x1 = (100 - t.b) / t.m; y1 = 100; }
      if (y1 < 0) { x1 = -t.b / t.m; y1 = 0; }
      svg.appendChild(nodo('line', {
        x1: ex(x0), y1: ey(y0), x2: ex(x1), y2: ey(y1),
        stroke: 'var(--texto)', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: .75
      }));
    }

    puntos.forEach(function (p) {
      var c = nodo('circle', {
        cx: ex(p.x), cy: ey(p.y), r: 6,
        fill: p.color || 'var(--escala-4)',
        opacity: .82,
        stroke: 'var(--superficie)', 'stroke-width': 1.5
      });
      c.appendChild(nodo('title', {}, p.titulo || ''));
      svg.appendChild(c);
    });
    return svg;
  }

  /* --- Barras agrupadas por banda de edad --- */
  function barrasAgrupadas(grupos, series, opciones) {
    opciones = opciones || {};
    var ancho = 720, alto = 330;
    var m = { arriba: 16, derecha: 14, abajo: 58, izquierda: 42 };
    var anchoUtil = ancho - m.izquierda - m.derecha;
    var altoUtil = alto - m.arriba - m.abajo;
    var svg = lienzo(ancho, alto, opciones.titulo || 'Barras por grupo', opciones.descripcion || '');
    var anchoGrupo = anchoUtil / grupos.length;
    var anchoBarra = Math.min(26, (anchoGrupo - 16) / series.length);

    [0, 25, 50, 75, 100].forEach(function (v) {
      var y = m.arriba + altoUtil - (v / 100) * altoUtil;
      svg.appendChild(nodo('line', {
        x1: m.izquierda, y1: y, x2: m.izquierda + anchoUtil, y2: y,
        stroke: 'var(--borde)', 'stroke-width': 1
      }));
      svg.appendChild(texto(m.izquierda - 8, y + 4, String(v), { ancla: 'end', tam: 11, color: 'var(--texto-tenue)' }));
    });

    grupos.forEach(function (g, i) {
      var centro = m.izquierda + anchoGrupo * i + anchoGrupo / 2;
      var inicio = centro - (anchoBarra * series.length) / 2;
      series.forEach(function (s, j) {
        var valor = g.valores[s.clave];
        var altura = Math.max(2, (valor / 100) * altoUtil);
        var x = inicio + j * anchoBarra;
        var rect = nodo('rect', {
          x: x + 1, y: m.arriba + altoUtil - altura,
          width: anchoBarra - 2, height: altura, rx: 3, fill: s.color
        });
        rect.appendChild(nodo('title', {}, g.etiqueta + ' · ' + s.nombre + ': ' + formato(valor)));
        svg.appendChild(rect);
      });
      svg.appendChild(texto(centro, alto - 34, g.etiqueta,
        { ancla: 'middle', tam: 12.5, peso: 600, color: 'var(--texto)' }));
      svg.appendChild(texto(centro, alto - 19, 'n = ' + g.n,
        { ancla: 'middle', tam: 11, color: 'var(--texto-tenue)' }));
    });
    return svg;
  }

  /* --- Matriz de correlaciones --- */
  function matriz(indices, valores, opciones) {
    opciones = opciones || {};
    var celda = 74, etiquetaIzq = 128, etiquetaSup = 66;
    // Margen derecho amplio: las etiquetas superiores van rotadas y sobresalen.
    var ancho = etiquetaIzq + celda * indices.length + 96;
    var alto = etiquetaSup + celda * indices.length + 8;
    var svg = lienzo(ancho, alto, opciones.titulo || 'Matriz de correlaciones',
      'Coeficientes de Pearson entre los cinco índices');

    function color(r) {
      var a = Math.abs(r);
      if (r === 1) return 'var(--borde)';
      var intensidad = a >= .7 ? 5 : a >= .5 ? 4 : a >= .3 ? 3 : a >= .15 ? 2 : 1;
      return r < 0 ? 'var(--apoyo)' : 'var(--escala-' + intensidad + ')';
    }

    indices.forEach(function (col, j) {
      var x = etiquetaIzq + celda * j + celda / 2;
      var t = texto(0, 0, col.corto, { ancla: 'start', tam: 11.5, peso: 600, color: 'var(--texto)' });
      t.setAttribute('transform', 'translate(' + x + ',' + (etiquetaSup - 8) + ') rotate(-38)');
      svg.appendChild(t);
    });

    indices.forEach(function (fila, i) {
      svg.appendChild(texto(etiquetaIzq - 10, etiquetaSup + celda * i + celda / 2 + 4, fila.corto,
        { ancla: 'end', tam: 11.5, peso: 600, color: 'var(--texto)' }));
      indices.forEach(function (col, j) {
        var r = valores[fila.clave][col.clave];
        var x = etiquetaIzq + celda * j;
        var y = etiquetaSup + celda * i;
        var a = Math.abs(r);
        var caja = nodo('rect', {
          x: x + 2, y: y + 2, width: celda - 4, height: celda - 4, rx: 7,
          fill: color(r),
          opacity: r === 1 ? .5 : Math.max(.22, a)
        });
        caja.appendChild(nodo('title', {}, fila.nombre + ' ~ ' + col.nombre + ': r = ' + formato(r, 2)));
        svg.appendChild(caja);
        svg.appendChild(texto(x + celda / 2, y + celda / 2 + 5,
          r === 1 ? '1' : formato(r, 2),
          { ancla: 'middle', tam: 13, peso: a >= .5 ? 800 : 600,
            color: a >= .5 && r !== 1 ? '#fff' : 'var(--texto)' }));
      });
    });
    return svg;
  }

  /* --- Comparación de dos muestras (pares de puntos unidos) --- */
  function comparacion(filas, opciones) {
    opciones = opciones || {};
    var altoFila = 52;
    var ancho = 720, margenIzq = 176, margenDer = 96;
    var alto = filas.length * altoFila + 34;
    var anchoUtil = ancho - margenIzq - margenDer;
    var svg = lienzo(ancho, alto, opciones.titulo || 'Comparación entre muestras', '');
    var maximo = 100;

    [0, 25, 50, 75, 100].forEach(function (v) {
      var x = margenIzq + (v / maximo) * anchoUtil;
      svg.appendChild(nodo('line', {
        x1: x, y1: 20, x2: x, y2: alto - 22, stroke: 'var(--borde)', 'stroke-width': 1
      }));
      svg.appendChild(texto(x, alto - 6, String(v), { ancla: 'middle', tam: 11, color: 'var(--texto-tenue)' }));
    });

    filas.forEach(function (f, i) {
      var y = 34 + i * altoFila;
      var x1 = margenIzq + (f.m1 / maximo) * anchoUtil;
      var x2 = margenIzq + (f.m2 / maximo) * anchoUtil;
      svg.appendChild(texto(margenIzq - 12, y + 4, f.etiqueta,
        { ancla: 'end', tam: 13, peso: 600, color: 'var(--texto)' }));
      svg.appendChild(nodo('line', {
        x1: x1, y1: y, x2: x2, y2: y, stroke: 'var(--borde-fuerte)', 'stroke-width': 3, 'stroke-linecap': 'round'
      }));
      var p1 = nodo('circle', { cx: x1, cy: y, r: 7, fill: 'var(--escala-4)' });
      p1.appendChild(nodo('title', {}, 'Muestra 1: ' + formato(f.m1, 2)));
      var p2 = nodo('circle', { cx: x2, cy: y, r: 7, fill: 'var(--vino)',
        stroke: 'var(--superficie)', 'stroke-width': 2 });
      p2.appendChild(nodo('title', {}, 'Muestra 2: ' + formato(f.m2, 2)));
      svg.appendChild(p1);
      svg.appendChild(p2);
      svg.appendChild(texto(ancho - 10, y + 4, 'p = ' + formato(f.p, 3),
        { ancla: 'end', tam: 12, peso: 600,
          color: f.p < 0.05 ? 'var(--rojo)' : 'var(--texto-tenue)' }));
    });
    return svg;
  }

  return {
    barras: barras,
    anillo: anillo,
    dispersion: dispersion,
    barrasAgrupadas: barrasAgrupadas,
    matriz: matriz,
    comparacion: comparacion
  };
})();
