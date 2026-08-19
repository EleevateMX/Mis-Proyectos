/*
 * visor.js — arma el catálogo del visor principal a partir de
 * datos/catalogo.json y conecta el generador de códigos QR.
 */
(function () {
  'use strict';

  var CLAVE_TEMA = 'mis-proyectos:tema';

  // --- Tema claro / oscuro ---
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
    if (boton) {
      boton.setAttribute('aria-pressed', String(esOscuro()));
      boton.addEventListener('click', function () {
        var nuevo = esOscuro() ? 'claro' : 'oscuro';
        document.documentElement.setAttribute('data-tema', nuevo);
        boton.setAttribute('aria-pressed', String(nuevo === 'oscuro'));
        try { localStorage.setItem(CLAVE_TEMA, nuevo); } catch (e) { /* ignorar */ }
      });
    }
  }

  function crear(etiqueta, clase, texto) {
    var e = document.createElement(etiqueta);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function urlAbsoluta(ruta) {
    return new URL(ruta, window.location.href).href;
  }

  function tarjetaModulo(modulo) {
    var tarjeta = crear('article', 'tarjeta modulo');
    var destino = modulo.ruta;

    if (modulo.dato) {
      var cinta = crear('div', 'modulo__cinta');
      cinta.appendChild(crear('div', 'modulo__tipo', modulo.tipo || 'Módulo'));
      var dato = crear('div', 'modulo__dato');
      dato.appendChild(crear('b', null, modulo.dato.valor));
      dato.appendChild(crear('span', null, modulo.dato.leyenda));
      cinta.appendChild(dato);
      tarjeta.appendChild(cinta);
    }

    var cuerpo = crear('div', 'modulo__cuerpo');
    var titulo = crear('h3');
    var enlace = crear('a', null, modulo.titulo);
    enlace.href = destino;
    enlace.style.color = 'inherit';
    enlace.style.textDecoration = 'none';
    titulo.appendChild(enlace);
    cuerpo.appendChild(titulo);

    if (modulo.subtitulo) cuerpo.appendChild(crear('p', 'modulo__sub', modulo.subtitulo));
    if (modulo.resumen) cuerpo.appendChild(crear('p', 'modulo__resumen', modulo.resumen));

    var meta = crear('div', 'modulo__meta');
    [modulo.materia, modulo.periodo, modulo.institucion].forEach(function (t) {
      if (t) meta.appendChild(crear('span', 'etiqueta', t));
    });
    cuerpo.appendChild(meta);

    if (modulo.accesos && modulo.accesos.length) {
      var accesos = crear('nav', 'modulo__accesos');
      accesos.setAttribute('aria-label', 'Secciones de ' + modulo.titulo);
      modulo.accesos.forEach(function (a) {
        var el = crear('a', null, a.etiqueta);
        el.href = destino + (a.ancla || '');
        accesos.appendChild(el);
      });
      cuerpo.appendChild(accesos);
    }
    tarjeta.appendChild(cuerpo);

    var pie = crear('div', 'modulo__pie');
    var abrir = crear('a', 'boton boton--principal boton--chico', 'Abrir módulo');
    abrir.href = destino;
    pie.appendChild(abrir);

    var verQR = crear('button', 'boton boton--chico', 'Ver su QR');
    verQR.type = 'button';
    verQR.addEventListener('click', function () {
      seleccionarDestino(modulo.id);
      document.getElementById('qr').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    pie.appendChild(verQR);
    tarjeta.appendChild(pie);

    return tarjeta;
  }

  var panel = null;
  var destinos = [];

  function seleccionarDestino(id) {
    var elegido = destinos.filter(function (d) { return d.id === id; })[0];
    if (!elegido || !panel) return;
    panel.actualizar(elegido.url, elegido.nombre);
    Array.prototype.forEach.call(
      document.querySelectorAll('#qr-selector button'),
      function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === id)); }
    );
  }

  function iniciarQR(catalogo) {
    var contenedorSelector = document.getElementById('qr-selector');
    var contenedorPanel = document.getElementById('qr-panel');
    if (!contenedorPanel || !window.PanelQR) return;

    destinos = [{ id: '__inicio', etiqueta: 'Portada del visor', url: urlAbsoluta('./'), nombre: 'qr-mis-proyectos' }];
    catalogo.modulos.forEach(function (m) {
      destinos.push({
        id: m.id,
        etiqueta: m.tipo ? m.tipo + ' · ' + (m.materia || m.titulo) : m.titulo,
        url: urlAbsoluta(m.ruta),
        nombre: 'qr-' + m.id
      });
    });

    destinos.forEach(function (d) {
      var b = crear('button', null, d.etiqueta);
      b.type = 'button';
      b.dataset.id = d.id;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { seleccionarDestino(d.id); });
      contenedorSelector.appendChild(b);
    });

    var inicial = destinos[destinos.length > 1 ? 1 : 0];
    panel = window.PanelQR.montar(contenedorPanel, { url: inicial.url, nombre: inicial.nombre });
    seleccionarDestino(inicial.id);
  }

  function pintarCatalogo(catalogo) {
    var rejilla = document.getElementById('rejilla-modulos');
    var publicados = catalogo.modulos.filter(function (m) { return m.publicado !== false; });

    rejilla.innerHTML = '';
    if (!publicados.length) {
      rejilla.appendChild(crear('div', 'tarjeta vacio', 'Todavía no hay módulos publicados.'));
    } else {
      publicados.forEach(function (m) { rejilla.appendChild(tarjetaModulo(m)); });
    }

    var cuenta = document.getElementById('cuenta-modulos');
    if (cuenta) {
      cuenta.textContent = publicados.length === 1
        ? '1 programa disponible'
        : publicados.length + ' programas disponibles';
    }
    var autor = document.getElementById('pie-autor');
    if (autor && catalogo.autor) autor.textContent = catalogo.titulo + ' · ' + catalogo.autor;
  }

  function iniciar() {
    iniciarTema();
    fetch('datos/catalogo.json', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('No se pudo leer el catálogo (' + r.status + ')');
        return r.json();
      })
      .then(function (catalogo) {
        pintarCatalogo(catalogo);
        iniciarQR(catalogo);
      })
      .catch(function (error) {
        var rejilla = document.getElementById('rejilla-modulos');
        rejilla.innerHTML = '';
        var aviso = crear('div', 'tarjeta vacio');
        aviso.appendChild(crear('p', null, 'No se pudo cargar el catálogo: ' + error.message));
        aviso.appendChild(crear('p', null,
          'Si abriste el archivo con doble clic, ábrelo con un servidor local ' +
          '(por ejemplo: python3 -m http.server) para que el navegador permita leer los datos.'));
        rejilla.appendChild(aviso);
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
