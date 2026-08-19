/*
 * qr-panel.js — panel reutilizable para mostrar y descargar el código QR de
 * una dirección. Lo usan tanto el visor principal como cada módulo.
 *
 * Requiere assets/js/qr.js.
 *
 *   PanelQR.montar(contenedor, { url: 'https://…', nombre: 'mi-modulo' });
 */
(function (global) {
  'use strict';

  var NIVELES = [
    { valor: 'L', etiqueta: 'L · más datos' },
    { valor: 'M', etiqueta: 'M · equilibrado' },
    { valor: 'Q', etiqueta: 'Q · resistente' },
    { valor: 'H', etiqueta: 'H · máxima tolerancia' }
  ];

  function elem(etiqueta, clase, texto) {
    var e = document.createElement(etiqueta);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function descargar(nombre, url) {
    var a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  /**
   * @param {HTMLElement} contenedor
   * @param {{url?: string, nombre?: string, nivel?: string, editable?: boolean}} opciones
   */
  function montar(contenedor, opciones) {
    opciones = opciones || {};
    var nombreArchivo = opciones.nombre || 'codigo-qr';
    var editable = opciones.editable !== false;

    contenedor.classList.add('qr-panel');
    contenedor.innerHTML = '';

    var controles = elem('div', 'qr-controles');
    var lienzo = elem('div', 'qr-lienzo');
    lienzo.setAttribute('role', 'img');

    var idCampo = 'qr-url-' + Math.random().toString(36).slice(2, 8);
    var etiquetaCampo = elem('label', 'qr-etiqueta', 'Dirección que abrirá el código');
    etiquetaCampo.setAttribute('for', idCampo);

    var campo = elem('input', 'qr-campo');
    campo.type = 'url';
    campo.id = idCampo;
    campo.spellcheck = false;
    campo.value = opciones.url || global.location.href;
    campo.disabled = !editable;

    var idNivel = idCampo + '-nivel';
    var etiquetaNivel = elem('label', 'qr-etiqueta', 'Corrección de errores');
    etiquetaNivel.setAttribute('for', idNivel);
    var selector = elem('select', 'qr-campo');
    selector.id = idNivel;
    NIVELES.forEach(function (n) {
      var op = elem('option', null, n.etiqueta);
      op.value = n.valor;
      selector.appendChild(op);
    });
    selector.value = opciones.nivel || 'M';

    var acciones = elem('div', 'qr-acciones');
    var btnPNG = elem('button', 'boton boton--chico boton--principal', 'Descargar PNG');
    var btnSVG = elem('button', 'boton boton--chico', 'Descargar SVG');
    var btnCopiar = elem('button', 'boton boton--chico', 'Copiar enlace');
    var btnImprimir = elem('button', 'boton boton--chico', 'Imprimir');
    [btnPNG, btnSVG, btnCopiar, btnImprimir].forEach(function (b) {
      b.type = 'button';
      acciones.appendChild(b);
    });

    var aviso = elem('p', 'qr-destino');
    aviso.setAttribute('aria-live', 'polite');

    controles.appendChild(etiquetaCampo);
    controles.appendChild(campo);
    if (editable) {
      controles.appendChild(etiquetaNivel);
      controles.appendChild(selector);
    }
    controles.appendChild(acciones);
    controles.appendChild(aviso);
    contenedor.appendChild(controles);
    contenedor.appendChild(lienzo);

    var modulosActuales = null;

    function pintar() {
      var texto = campo.value.trim();
      if (!texto) {
        lienzo.innerHTML = '';
        aviso.textContent = 'Escribe una dirección para generar el código.';
        modulosActuales = null;
        return;
      }
      try {
        modulosActuales = global.QR.generar(texto, { nivel: selector.value });
        lienzo.innerHTML = global.QR.aSVG(modulosActuales, {
          modulo: 8, margen: 4, claro: '#ffffff', oscuro: '#111111'
        });
        lienzo.setAttribute('aria-label', 'Código QR de ' + texto);
        aviso.textContent = texto;
      } catch (error) {
        lienzo.innerHTML = '';
        modulosActuales = null;
        aviso.textContent = 'No se pudo generar el código: ' + error.message;
      }
    }

    campo.addEventListener('input', pintar);
    selector.addEventListener('change', pintar);

    btnPNG.addEventListener('click', function () {
      if (!modulosActuales) return;
      var canvas = document.createElement('canvas');
      // 20 px por módulo: tamaño de sobra para imprimir o proyectar.
      global.QR.aCanvas(modulosActuales, canvas, { modulo: 20, margen: 4 });
      descargar(nombreArchivo + '.png', canvas.toDataURL('image/png'));
    });

    btnSVG.addEventListener('click', function () {
      if (!modulosActuales) return;
      var svg = global.QR.aSVG(modulosActuales, { modulo: 20, margen: 4 });
      var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      descargar(nombreArchivo + '.svg', url);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });

    btnCopiar.addEventListener('click', function () {
      var texto = campo.value.trim();
      var previo = btnCopiar.textContent;
      function confirmar(ok) {
        btnCopiar.textContent = ok ? 'Enlace copiado' : 'Copia manual';
        setTimeout(function () { btnCopiar.textContent = previo; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto).then(function () { confirmar(true); },
                                                  function () { confirmar(false); });
      } else {
        campo.select();
        confirmar(false);
      }
    });

    btnImprimir.addEventListener('click', function () {
      if (!modulosActuales) return;
      var svg = global.QR.aSVG(modulosActuales, { modulo: 12, margen: 4 });
      var v = window.open('', '_blank');
      if (!v) { aviso.textContent = 'El navegador bloqueó la ventana de impresión.'; return; }
      v.document.write(
        '<!doctype html><meta charset="utf-8"><title>Código QR · ' + nombreArchivo + '</title>' +
        '<style>body{margin:0;display:grid;place-items:center;min-height:100vh;' +
        'font-family:system-ui,sans-serif;text-align:center;gap:16px}' +
        'p{max-width:420px;word-break:break-all;font-size:12px;color:#555}</style>' +
        '<div>' + svg + '<p>' + campo.value.replace(/[<>&]/g, '') + '</p></div>');
      v.document.close();
      v.focus();
      setTimeout(function () { v.print(); }, 250);
    });

    pintar();

    return {
      actualizar: function (url, nombre) {
        campo.value = url;
        if (nombre) nombreArchivo = nombre;
        pintar();
      },
      urlActual: function () { return campo.value.trim(); }
    };
  }

  global.PanelQR = { montar: montar };
})(window);
