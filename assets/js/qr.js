/*
 * qr.js — generador de códigos QR sin dependencias externas.
 *
 * Codifica en modo byte (UTF-8), elige la versión más pequeña que alcance y
 * aplica la máscara con menor penalización, según ISO/IEC 18004.
 *
 * Uso:
 *   const m = QR.generar('https://ejemplo.mx');   // matriz de booleanos
 *   QR.aSVG(m, { modulo: 8, margen: 4 });          // cadena SVG
 *   QR.aCanvas(m, canvas, { modulo: 8 });          // dibuja en un canvas
 */
(function (global) {
  'use strict';

  // Codewords de corrección por bloque, indexados [nivel][versión].
  var EC_POR_BLOQUE = {
    L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28,
        28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26,
        26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30,
        28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28,
        30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  };

  // Número de bloques de corrección, indexados [nivel][versión].
  var BLOQUES = {
    L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8,
        8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16,
        17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20,
        23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25,
        25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
  };

  var BITS_FORMATO = { L: 1, M: 0, Q: 3, H: 2 };

  // --- Aritmética en GF(256), polinomio primitivo 0x11D ---
  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function mulGF(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  // Polinomio generador de grado `grado`.
  function generador(grado) {
    var poly = [1];
    for (var i = 0; i < grado; i++) {
      var siguiente = new Array(poly.length + 1).fill(0);
      for (var j = 0; j < poly.length; j++) {
        siguiente[j] ^= poly[j];
        siguiente[j + 1] ^= mulGF(poly[j], EXP[i]);
      }
      poly = siguiente;
    }
    return poly;
  }

  // Codewords de corrección para un bloque de datos.
  function corregir(datos, numEc) {
    var gen = generador(numEc);
    var resto = new Array(numEc).fill(0);
    for (var i = 0; i < datos.length; i++) {
      var factor = datos[i] ^ resto[0];
      resto.shift();
      resto.push(0);
      for (var j = 0; j < numEc; j++) resto[j] ^= mulGF(gen[j + 1], factor);
    }
    return resto;
  }

  // --- Geometría de la versión ---
  function modulosCrudos(version) {
    var total = (16 * version + 128) * version + 64;
    if (version >= 2) {
      var alineacion = Math.floor(version / 7) + 2;
      total -= (25 * alineacion - 10) * alineacion - 55;
      if (version >= 7) total -= 36;
    }
    return total;
  }

  function totalCodewords(version) {
    return Math.floor(modulosCrudos(version) / 8);
  }

  function codewordsDatos(version, nivel) {
    var bloques = BLOQUES[nivel][version - 1];
    return totalCodewords(version) - EC_POR_BLOQUE[nivel][version - 1] * bloques;
  }

  function posicionesAlineacion(version) {
    if (version === 1) return [];
    var cantidad = Math.floor(version / 7) + 2;
    // La versión 32 es la única excepción a la fórmula del paso.
    var paso = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (cantidad * 2 - 2)) * 2;
    var posiciones = [6];
    for (var pos = version * 4 + 10; posiciones.length < cantidad; pos -= paso) {
      posiciones.splice(1, 0, pos); // queda en orden ascendente
    }
    return posiciones;
  }

  // --- Codificación de los datos ---
  function aBytesUTF8(texto) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(texto));
    var bytes = [];
    for (var i = 0; i < texto.length; i++) {
      var c = texto.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return bytes;
  }

  function bitsLongitud(version) {
    return version < 10 ? 8 : 16; // modo byte
  }

  function construirBits(bytes, version) {
    var bits = [];
    function agregar(valor, cantidad) {
      for (var i = cantidad - 1; i >= 0; i--) bits.push((valor >> i) & 1);
    }
    agregar(4, 4);                              // indicador de modo byte
    agregar(bytes.length, bitsLongitud(version));
    for (var i = 0; i < bytes.length; i++) agregar(bytes[i], 8);
    return bits;
  }

  function bitsAcodewords(bits, capacidadBytes) {
    var capacidadBits = capacidadBytes * 8;
    var terminador = Math.min(4, capacidadBits - bits.length);
    for (var i = 0; i < terminador; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    var cws = [];
    for (var j = 0; j < bits.length; j += 8) {
      var b = 0;
      for (var k = 0; k < 8; k++) b = (b << 1) | bits[j + k];
      cws.push(b);
    }
    var relleno = [0xec, 0x11];
    for (var r = 0; cws.length < capacidadBytes; r++) cws.push(relleno[r % 2]);
    return cws;
  }

  // Intercala bloques de datos y de corrección.
  function intercalar(cws, version, nivel) {
    var numBloques = BLOQUES[nivel][version - 1];
    var ecPorBloque = EC_POR_BLOQUE[nivel][version - 1];
    var totalDatos = codewordsDatos(version, nivel);
    var bloquesCortos = numBloques - (totalDatos % numBloques);
    var largoCorto = Math.floor(totalDatos / numBloques);

    var datos = [], ecs = [], offset = 0;
    for (var b = 0; b < numBloques; b++) {
      var largo = largoCorto + (b < bloquesCortos ? 0 : 1);
      var bloque = cws.slice(offset, offset + largo);
      offset += largo;
      datos.push(bloque);
      ecs.push(corregir(bloque, ecPorBloque));
    }

    var salida = [];
    for (var i = 0; i < largoCorto + 1; i++) {
      for (var j = 0; j < numBloques; j++) {
        if (i < datos[j].length) salida.push(datos[j][i]);
      }
    }
    for (var e = 0; e < ecPorBloque; e++) {
      for (var k = 0; k < numBloques; k++) salida.push(ecs[k][e]);
    }
    return salida;
  }

  // --- Trazado de la matriz ---
  function crearMatriz(version) {
    var tam = version * 4 + 17;
    var modulos = [], reservado = [];
    for (var i = 0; i < tam; i++) {
      modulos.push(new Array(tam).fill(false));
      reservado.push(new Array(tam).fill(false));
    }
    return { tam: tam, modulos: modulos, reservado: reservado, version: version };
  }

  function poner(m, x, y, valor) {
    m.modulos[y][x] = valor;
    m.reservado[y][x] = true;
  }

  function patronBusqueda(m, cx, cy) {
    for (var dy = -4; dy <= 4; dy++) {
      for (var dx = -4; dx <= 4; dx++) {
        var x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= m.tam || y >= m.tam) continue;
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        poner(m, x, y, d !== 2 && d !== 4);
      }
    }
  }

  function patronAlineacion(m, cx, cy) {
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        poner(m, cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }

  function dibujarPatrones(m) {
    patronBusqueda(m, 3, 3);
    patronBusqueda(m, m.tam - 4, 3);
    patronBusqueda(m, 3, m.tam - 4);

    for (var i = 8; i < m.tam - 8; i++) {
      poner(m, i, 6, i % 2 === 0);
      poner(m, 6, i, i % 2 === 0);
    }

    var pos = posicionesAlineacion(m.version);
    for (var a = 0; a < pos.length; a++) {
      for (var b = 0; b < pos.length; b++) {
        var esquina = (a === 0 && b === 0) || (a === 0 && b === pos.length - 1) ||
                      (a === pos.length - 1 && b === 0);
        if (!esquina) patronAlineacion(m, pos[a], pos[b]);
      }
    }

    // Reserva de las zonas de formato y de versión.
    for (var k = 0; k <= 8; k++) {
      if (k !== 6) { m.reservado[8][k] = true; m.reservado[k][8] = true; }
    }
    for (var j = 0; j < 8; j++) {
      m.reservado[8][m.tam - 1 - j] = true;
      m.reservado[m.tam - 1 - j][8] = true;
    }
    poner(m, 8, m.tam - 8, true); // módulo siempre oscuro

    if (m.version >= 7) {
      for (var v = 0; v < 18; v++) {
        var fila = Math.floor(v / 3), col = v % 3;
        m.reservado[fila][m.tam - 11 + col] = true;
        m.reservado[m.tam - 11 + col][fila] = true;
      }
    }
  }

  function dibujarVersion(m) {
    if (m.version < 7) return;
    var resto = m.version;
    for (var i = 0; i < 12; i++) resto = (resto << 1) ^ ((resto >>> 11) * 0x1f25);
    var bits = (m.version << 12) | resto;
    for (var j = 0; j < 18; j++) {
      var bit = ((bits >> j) & 1) === 1;
      var fila = Math.floor(j / 3), col = j % 3;
      m.modulos[fila][m.tam - 11 + col] = bit;
      m.modulos[m.tam - 11 + col][fila] = bit;
    }
  }

  function dibujarFormato(m, nivel, mascara) {
    var datos = (BITS_FORMATO[nivel] << 3) | mascara;
    var resto = datos;
    for (var i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
    var bits = ((datos << 10) | resto) ^ 0x5412;

    // Primera copia: columna 8 hacia abajo y fila 8 hacia la izquierda.
    for (var j = 0; j <= 5; j++) m.modulos[j][8] = ((bits >> j) & 1) === 1;
    m.modulos[7][8] = ((bits >> 6) & 1) === 1;
    m.modulos[8][8] = ((bits >> 7) & 1) === 1;
    m.modulos[8][7] = ((bits >> 8) & 1) === 1;
    for (var k = 9; k < 15; k++) m.modulos[8][14 - k] = ((bits >> k) & 1) === 1;

    // Segunda copia: fila 8 desde la derecha y columna 8 desde abajo.
    for (var p = 0; p < 8; p++) m.modulos[8][m.tam - 1 - p] = ((bits >> p) & 1) === 1;
    for (var q = 8; q < 15; q++) m.modulos[m.tam - 15 + q][8] = ((bits >> q) & 1) === 1;
    m.modulos[m.tam - 8][8] = true; // módulo siempre oscuro
  }

  function dibujarDatos(m, cws) {
    var i = 0;
    for (var derecha = m.tam - 1; derecha >= 1; derecha -= 2) {
      if (derecha === 6) derecha = 5; // la columna 6 es el patrón de tiempo
      for (var v = 0; v < m.tam; v++) {
        for (var c = 0; c < 2; c++) {
          var x = derecha - c;
          var haciaArriba = ((derecha + 1) & 2) === 0;
          var y = haciaArriba ? m.tam - 1 - v : v;
          if (m.reservado[y][x]) continue;
          var bit = false;
          if (i < cws.length * 8) bit = ((cws[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
          m.modulos[y][x] = bit;
          i++;
        }
      }
    }
  }

  function aplicarMascara(m, mascara) {
    for (var y = 0; y < m.tam; y++) {
      for (var x = 0; x < m.tam; x++) {
        if (m.reservado[y][x]) continue;
        var invertir;
        switch (mascara) {
          case 0: invertir = (x + y) % 2 === 0; break;
          case 1: invertir = y % 2 === 0; break;
          case 2: invertir = x % 3 === 0; break;
          case 3: invertir = (x + y) % 3 === 0; break;
          case 4: invertir = (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0; break;
          case 5: invertir = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: invertir = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          default: invertir = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        }
        if (invertir) m.modulos[y][x] = !m.modulos[y][x];
      }
    }
  }

  // Penalización de la máscara según las cuatro reglas del estándar.
  function penalizacion(m) {
    var n = m.tam, total = 0, x, y;

    function corridas(obtener) {
      var suma = 0;
      for (var a = 0; a < n; a++) {
        var color = obtener(a, 0), largo = 1;
        for (var b = 1; b < n; b++) {
          var actual = obtener(a, b);
          if (actual === color) {
            largo++;
          } else {
            if (largo >= 5) suma += largo - 2;
            color = actual;
            largo = 1;
          }
        }
        if (largo >= 5) suma += largo - 2;
      }
      return suma;
    }
    total += corridas(function (f, c) { return m.modulos[f][c]; });
    total += corridas(function (c, f) { return m.modulos[f][c]; });

    for (y = 0; y < n - 1; y++) {
      for (x = 0; x < n - 1; x++) {
        var v = m.modulos[y][x];
        if (v === m.modulos[y][x + 1] && v === m.modulos[y + 1][x] && v === m.modulos[y + 1][x + 1]) {
          total += 3;
        }
      }
    }

    // Secuencia 1:1:3:1:1 seguida o precedida de cuatro módulos claros.
    var ADELANTE = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    var ATRAS    = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    function reglaTres(obtener) {
      var suma = 0;
      for (var a = 0; a < n; a++) {
        for (var b = 0; b <= n - 11; b++) {
          var coincideAdelante = true, coincideAtras = true;
          for (var i = 0; i < 11; i++) {
            var v = obtener(a, b + i) ? 1 : 0;
            if (v !== ADELANTE[i]) coincideAdelante = false;
            if (v !== ATRAS[i]) coincideAtras = false;
            if (!coincideAdelante && !coincideAtras) break;
          }
          if (coincideAdelante || coincideAtras) suma += 40;
        }
      }
      return suma;
    }
    total += reglaTres(function (f, c) { return m.modulos[f][c]; });
    total += reglaTres(function (c, f) { return m.modulos[f][c]; });

    var oscuros = 0;
    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) if (m.modulos[y][x]) oscuros++;
    }
    var porcentaje = (oscuros * 100) / (n * n);
    total += Math.floor(Math.abs(porcentaje - 50) / 5) * 10;
    return total;
  }

  function clonar(m) {
    return {
      tam: m.tam, version: m.version,
      modulos: m.modulos.map(function (f) { return f.slice(); }),
      reservado: m.reservado.map(function (f) { return f.slice(); })
    };
  }

  /**
   * Genera la matriz de módulos de un código QR.
   * @param {string} texto
   * @param {{nivel?: 'L'|'M'|'Q'|'H', version?: number}} opciones
   * @returns {boolean[][]} matriz [fila][columna]; true = módulo oscuro
   */
  function generar(texto, opciones) {
    opciones = opciones || {};
    var nivel = opciones.nivel || 'M';
    if (!EC_POR_BLOQUE[nivel]) throw new Error('Nivel de corrección no válido: ' + nivel);

    var bytes = aBytesUTF8(String(texto));
    var version = opciones.version || 0;
    if (!version) {
      for (var v = 1; v <= 40; v++) {
        var capacidad = codewordsDatos(v, nivel) * 8;
        if (4 + bitsLongitud(v) + bytes.length * 8 <= capacidad) { version = v; break; }
      }
      if (!version) throw new Error('El contenido excede la capacidad de un código QR');
    }

    var bits = construirBits(bytes, version);
    if (bits.length > codewordsDatos(version, nivel) * 8) {
      throw new Error('El contenido no cabe en la versión ' + version);
    }
    var cws = intercalar(bitsAcodewords(bits, codewordsDatos(version, nivel)), version, nivel);

    var base = crearMatriz(version);
    dibujarPatrones(base);
    dibujarVersion(base);
    dibujarDatos(base, cws);

    var mejor = null, mejorPuntaje = Infinity;
    var desde = opciones.mascara == null ? 0 : opciones.mascara;
    var hasta = opciones.mascara == null ? 7 : opciones.mascara;
    for (var mascara = desde; mascara <= hasta; mascara++) {
      var candidato = clonar(base);
      aplicarMascara(candidato, mascara);
      dibujarFormato(candidato, nivel, mascara);
      var puntaje = penalizacion(candidato);
      if (puntaje < mejorPuntaje) { mejorPuntaje = puntaje; mejor = candidato; }
    }
    return mejor.modulos;
  }

  /** Devuelve el QR como cadena SVG. */
  function aSVG(modulos, opciones) {
    opciones = opciones || {};
    var modulo = opciones.modulo || 8;
    var margen = opciones.margen == null ? 4 : opciones.margen;
    var tam = modulos.length;
    var lado = (tam + margen * 2) * modulo;
    var claro = opciones.claro || '#ffffff';
    var oscuro = opciones.oscuro || '#000000';

    var camino = [];
    for (var y = 0; y < tam; y++) {
      for (var x = 0; x < tam; x++) {
        if (modulos[y][x]) {
          camino.push('M' + (x + margen) * modulo + ' ' + (y + margen) * modulo +
                      'h' + modulo + 'v' + modulo + 'h-' + modulo + 'z');
        }
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + lado + '" height="' + lado +
           '" viewBox="0 0 ' + lado + ' ' + lado + '" shape-rendering="crispEdges">' +
           '<rect width="' + lado + '" height="' + lado + '" fill="' + claro + '"/>' +
           '<path fill="' + oscuro + '" d="' + camino.join('') + '"/></svg>';
  }

  /** Dibuja el QR en un elemento canvas. */
  function aCanvas(modulos, canvas, opciones) {
    opciones = opciones || {};
    var modulo = opciones.modulo || 8;
    var margen = opciones.margen == null ? 4 : opciones.margen;
    var tam = modulos.length;
    var lado = (tam + margen * 2) * modulo;
    canvas.width = lado;
    canvas.height = lado;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = opciones.claro || '#ffffff';
    ctx.fillRect(0, 0, lado, lado);
    ctx.fillStyle = opciones.oscuro || '#000000';
    for (var y = 0; y < tam; y++) {
      for (var x = 0; x < tam; x++) {
        if (modulos[y][x]) ctx.fillRect((x + margen) * modulo, (y + margen) * modulo, modulo, modulo);
      }
    }
    return canvas;
  }

  var API = {
    generar: generar, aSVG: aSVG, aCanvas: aCanvas,
    // Expuesto para las pruebas de assets/js/qr.pruebas.js
    _penalizacion: function (modulos) { return penalizacion({ tam: modulos.length, modulos: modulos }); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.QR = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
