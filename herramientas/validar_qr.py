# -*- coding: utf-8 -*-
"""Valida assets/js/qr.js contra la libreria de referencia `qrcode` de Python.

Compara la matriz de modulos generada por el JS con la de la libreria para
todas las versiones (1-40), los cuatro niveles de correccion y las ocho
mascaras, y ademas decodifica el resultado con OpenCV para comprobar que el
simbolo es legible.

    pip install qrcode opencv-python-headless numpy
    python3 herramientas/validar_qr.py

Nota sobre la mascara automatica: esta implementacion puntua el simbolo
completo (con la informacion de formato ya escrita), como indica el estandar;
la libreria de Python puntua con esa zona en blanco. Por eso la mascara elegida
puede diferir, y la comparacion se hace forzando cada mascara.
"""
import json
import os
import random
import subprocess
import sys
import tempfile

import qrcode
from qrcode.util import QRData, MODE_8BIT_BYTE
from qrcode.constants import (ERROR_CORRECT_L, ERROR_CORRECT_M,
                              ERROR_CORRECT_Q, ERROR_CORRECT_H)

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QR_JS = os.path.join(RAIZ, 'assets', 'js', 'qr.js')
NIVELES = {'L': ERROR_CORRECT_L, 'M': ERROR_CORRECT_M,
           'Q': ERROR_CORRECT_Q, 'H': ERROR_CORRECT_H}

PUENTE_JS = """
const QR = require(process.argv[2]);
const casos = JSON.parse(require('fs').readFileSync(process.argv[3], 'utf8'));
const clave = m => m.map(f => f.map(v => v ? 1 : 0).join('')).join('|');
console.log(JSON.stringify(casos.map(c => {
  if (c.todasLasMascaras) {
    const r = [];
    for (let k = 0; k < 8; k++) r.push(clave(QR.generar(c.texto, {nivel: c.nivel, mascara: k})));
    return r;
  }
  return clave(QR.generar(c.texto, {nivel: c.nivel}));
})));
"""


def matrices_js(casos):
    with tempfile.TemporaryDirectory() as tmp:
        js = os.path.join(tmp, 'puente.js')
        entrada = os.path.join(tmp, 'casos.json')
        with open(js, 'w', encoding='utf-8') as fh:
            fh.write(PUENTE_JS)
        with open(entrada, 'w', encoding='utf-8') as fh:
            json.dump(casos, fh)
        salida = subprocess.check_output(['node', js, QR_JS, entrada])
    return json.loads(salida.decode('utf-8'))


def matriz_referencia(texto, nivel, mascara=None):
    qr = qrcode.QRCode(error_correction=NIVELES[nivel], border=0, mask_pattern=mascara)
    qr.add_data(QRData(texto.encode('utf-8'), mode=MODE_8BIT_BYTE))
    qr.make(fit=True)
    filas = qr.get_matrix()
    return '|'.join(''.join('1' if v else '0' for v in f) for f in filas), qr.version


def casos_todas_las_versiones():
    """Un caso por version en cada nivel de correccion."""
    random.seed(11)
    casos = []
    for nivel in 'LMQH':
        vistas = set()
        for largo in range(1, 3000, 7):
            texto = ''.join(random.choice('abZ09 -_/:.#áé') for _ in range(largo))
            try:
                _, version = matriz_referencia(texto, nivel)
            except Exception:
                break
            if version not in vistas:
                vistas.add(version)
                casos.append({'texto': texto, 'nivel': nivel, 'todasLasMascaras': True})
    return casos


def comparar_matrices():
    casos = casos_todas_las_versiones()
    obtenidas = matrices_js(casos)
    ok = fallos = 0
    versiones = set()
    for caso, mascaras in zip(casos, obtenidas):
        for k in range(8):
            esperada, version = matriz_referencia(caso['texto'], caso['nivel'], k)
            versiones.add(version)
            if esperada == mascaras[k]:
                ok += 1
            else:
                fallos += 1
                print('  DIFIERE nivel %s version %d mascara %d' % (caso['nivel'], version, k))
    print('Matrices identicas a la referencia: %d/%d' % (ok, ok + fallos))
    print('Versiones cubiertas: %d (de la %d a la %d)' % (len(versiones), min(versiones), max(versiones)))
    return fallos == 0


def comprobar_lectura():
    """Renderiza y decodifica para confirmar que el simbolo es legible."""
    try:
        import cv2
        import numpy as np
    except ImportError:
        print('OpenCV no instalado: se omite la prueba de lectura')
        return True

    textos = [
        'https://eleevatemx.github.io/Mis-Proyectos/',
        'https://eleevatemx.github.io/Mis-Proyectos/modulos/ansiedad-infantil/',
        'https://eleevatemx.github.io/Mis-Proyectos/modulos/ansiedad-infantil/#resultados',
        'Perfil de ansiedad — UVM · red de apoyo r = −0.81 · niñas y niños de 6 a 14 años',
    ]
    casos = [{'texto': t, 'nivel': n} for t in textos for n in 'LMQH']
    matrices = matrices_js(casos)
    detector = cv2.QRCodeDetector()
    margen = 4

    def render(filas, escala):
        n = len(filas)
        lado = (n + 2 * margen) * escala
        img = np.ones((lado, lado), dtype=np.uint8) * 255
        for y, fila in enumerate(filas):
            for x, ch in enumerate(fila):
                if ch == '1':
                    img[(y + margen) * escala:(y + margen + 1) * escala,
                        (x + margen) * escala:(x + margen + 1) * escala] = 0
        return img

    def decodifica(cadena, esperado):
        # El detector de OpenCV es poco fiable con modulos muy pequenos,
        # asi que se intenta a varias escalas antes de darlo por ilegible.
        filas = cadena.split('|')
        return any(detector.detectAndDecode(render(filas, e))[0] == esperado
                   for e in (10, 20, 30))

    ok = fallos = omitidos = 0
    for caso, cadena in zip(casos, matrices):
        if decodifica(cadena, caso['texto']):
            ok += 1
            continue
        # Si la referencia tampoco se deja leer, es un limite del detector.
        referencia, _ = matriz_referencia(caso['texto'], caso['nivel'])
        if not decodifica(referencia, caso['texto']):
            omitidos += 1
            print('  el detector tampoco lee la referencia (nivel %s): %r'
                  % (caso['nivel'], caso['texto'][:50]))
        else:
            fallos += 1
            print('  no se pudo leer (nivel %s): %r' % (caso['nivel'], caso['texto'][:50]))
    print('Codigos decodificados: %d/%d%s'
          % (ok, len(casos), ' (%d omitidos por el detector)' % omitidos if omitidos else ''))
    return fallos == 0


if __name__ == '__main__':
    print('Validando %s\n' % QR_JS)
    bien = comparar_matrices()
    print()
    bien = comprobar_lectura() and bien
    print('\n%s' % ('TODO CORRECTO' if bien else 'HAY FALLOS'))
    sys.exit(0 if bien else 1)
