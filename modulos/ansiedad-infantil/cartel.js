/*
 * cartel.js — dibuja las figuras del cartel a partir de datos/estudio.json,
 * usando las mismas funciones de graficas.js que el visor del módulo.
 */
(function () {
  'use strict';

  var G = window.Graficas;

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

  function num(v, d) {
    return Number(v).toFixed(d == null ? 2 : d).replace('-', '−');
  }

  function pintar(datos) {
    // Fig. 2 · dispersión
    var puntos = datos.casos.map(function (c) {
      return {
        x: c.apoyo, y: c.dependencia,
        color: 'var(--e4)',
        titulo: c.banda + ' años · apoyo ' + c.apoyo + ' · dependencia ' + c.dependencia
      };
    });
    var recta = minimosCuadrados(
      datos.casos.map(function (c) { return c.apoyo; }),
      datos.casos.map(function (c) { return c.dependencia; })
    );
    document.getElementById('fig-dispersion').appendChild(G.dispersion(puntos, {
      titulo: 'Figura 2. Red de apoyo y dependencia o separación',
      descripcion: '45 participantes; la nube desciende de izquierda a derecha (r = −0.81)',
      ejeX: 'Red de apoyo (0–100)',
      ejeY: 'Dependencia / separación (0–100)',
      tendencia: recta
    }));

    // Fig. 1 · anillo de niveles
    var colores = {
      'mínimo': 'var(--e1)', 'leve': 'var(--e2)',
      'moderado': 'var(--e3)', 'marcado': 'var(--e5)'
    };
    document.getElementById('fig-anillo').appendChild(G.anillo(
      datos.distribucion.map(function (d) {
        return { etiqueta: d.nivel, valor: d.n, pct: d.pct, color: colores[d.nivel] };
      }),
      { titulo: 'Figura 1. Distribución por nivel global de ansiedad', centro: '7/10', centroPie: 'mínimo o leve' }
    ));

    // Fig. 4 · ansiedad social por banda de edad
    document.getElementById('fig-bandas').appendChild(G.barras(
      datos.bandas.map(function (b) {
        return {
          etiqueta: b.clave === '14' ? '14 años' : b.clave + ' años',
          valor: b.social,
          destacado: b.clave === '8-9',
          color: b.clave === '8-9' ? 'var(--e5)' : 'var(--e2)'
        };
      }),
      { titulo: 'Figura 4. Ansiedad social por banda de edad', margenIzq: 110 }
    ));

    // Fig. 3 · medias de los cinco índices
    document.getElementById('fig-medias').appendChild(G.barras(
      datos.descriptivos.map(function (d) {
        return {
          etiqueta: d.indice,
          valor: d.media,
          destacado: d.clave === 'apoyo',
          color: d.clave === 'apoyo' ? 'var(--apoyo)' : (d.clave === 'social' ? 'var(--e4)' : 'var(--e2)')
        };
      }),
      { titulo: 'Figura 3. Medias de los cinco índices', margenIzq: 190 }
    ));

    // Tabla de asociaciones
    var contenedor = document.getElementById('tabla-correlaciones');
    var t = document.createElement('table');
    var thead = document.createElement('thead');
    thead.innerHTML = '<tr><th scope="col">Par de índices</th><th scope="col" class="num">r</th></tr>';
    t.appendChild(thead);
    var tbody = document.createElement('tbody');
    datos.correlaciones.pares.slice(0, 5).forEach(function (p, i) {
      var tr = document.createElement('tr');
      if (i === 0) tr.className = 'destacada';
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = p.a + ' ~ ' + p.b;
      var td = document.createElement('td');
      td.className = 'num';
      td.textContent = (p.r > 0 ? '+' : '') + num(p.r);
      tr.appendChild(th);
      tr.appendChild(td);
      tbody.appendChild(tr);
    });
    var extra = document.createElement('tr');
    extra.innerHTML = '<th scope="row">Inatención ~ resto</th><td class="num">0.01–0.12</td>';
    tbody.appendChild(extra);
    t.appendChild(tbody);
    contenedor.appendChild(t);
  }

  function fallo(mensaje) {
    ['fig-dispersion', 'fig-anillo', 'fig-bandas', 'fig-medias', 'tabla-correlaciones']
      .forEach(function (id) {
        var e = document.getElementById(id);
        if (e) e.textContent = mensaje;
      });
  }

  fetch('datos/estudio.json', { cache: 'no-cache' })
    .then(function (r) {
      if (!r.ok) throw new Error('estado ' + r.status);
      return r.json();
    })
    .then(pintar)
    .catch(function (error) {
      fallo('No se pudieron cargar los datos (' + error.message + '). ' +
        'Sirve la carpeta con un servidor local para ver las figuras.');
    });
})();
