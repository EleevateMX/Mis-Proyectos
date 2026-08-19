# -*- coding: utf-8 -*-
"""Normaliza el libro de Excel del estudio a JSON.

Excel convirtio a fecha varias celdas de Edad y Banda; aqui se revierten.

Uso:
    python3 herramientas/exportar_datos.py [ruta/al/Ansiedad_Curso_de_Verano.xlsx]
"""
import json, datetime, statistics, math, os, sys
import openpyxl

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'herramientas', 'Ansiedad_Curso_de_Verano.xlsx')
if not os.path.exists(SRC):
    sys.exit('No se encontro el libro de Excel: %s\nPasa la ruta como argumento.' % SRC)
wb = openpyxl.load_workbook(SRC, data_only=True)

BANDA_POR_FECHA = {
    (7, 6): '6-7',
    (9, 8): '8-9',
    (11, 10): '10-11',
}

def norm_edad(v):
    if isinstance(v, datetime.datetime):
        return v.day          # 1900-01-11 -> 11
    return int(v)

def norm_banda(v):
    if isinstance(v, datetime.datetime):
        key = (v.month, v.day)   # 2026-07-06 -> (7, 6) -> '6-7'
        if key in BANDA_POR_FECHA:
            return BANDA_POR_FECHA[key]
        raise ValueError('banda desconocida: %r' % (v,))
    if isinstance(v, (int, float)):
        return str(int(v))
    return str(v).strip()

def num(v):
    if v is None or v == 'N/E':
        return None
    return float(v)

ws = wb['1. Datos']
casos = []
for row in ws.iter_rows(min_row=2, max_row=46, values_only=True):
    if row[0] is None:
        continue
    casos.append({
        'nombre': row[0],
        'muestra': 1 if row[1] == 'Muestra 1' else 2,
        'edad': norm_edad(row[2]),
        'banda': norm_banda(row[3]),
        'social': num(row[4]),
        'general': num(row[5]),
        'inatencion': num(row[6]),
        'dependencia': num(row[7]),
        'apoyo': num(row[8]),
        'moduloAtencion': row[9] == 'Sí',
        'modulos': [m.strip() for m in str(row[10]).split(',')],
        'aplicador': row[11],
        'fecha': row[12].strftime('%Y-%m-%d') if isinstance(row[12], datetime.datetime) else str(row[12]),
        'observaciones': row[13],
    })

# Nivel global: cortes del instrumento sobre el indice de ansiedad social.
def nivel(social):
    if social < 25:  return 'mínimo'
    if social < 45:  return 'leve'
    if social < 65:  return 'moderado'
    return 'marcado'

clas = {r[0]: r[4] for r in wb['2. Clasificación'].iter_rows(min_row=2, max_row=46, values_only=True) if r[0]}
for c in casos:
    c['nivel'] = nivel(c['social'])
    esperado = clas[c['nombre']]
    assert c['nivel'] == esperado, (c['nombre'], c['nivel'], esperado)

assert len(casos) == 45, len(casos)
print('45 casos, niveles concuerdan con la hoja 2')

# --- Verificacion de los agregados publicados en las hojas 3-5 ---
def col(campo, filtro=lambda c: True):
    return [c[campo] for c in casos if filtro(c) and c[campo] is not None]

def pearson(xs, ys):
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    sxx = sum((x - mx) ** 2 for x in xs)
    syy = sum((y - my) ** 2 for y in ys)
    return sxy / math.sqrt(sxx * syy)

INDICES = [('social', 'Ansiedad social'), ('general', 'Ansiedad general'),
           ('inatencion', 'Inatención'), ('dependencia', 'Dependencia / separación'),
           ('apoyo', 'Red de apoyo')]

descriptivos = []
for k, etiqueta in INDICES:
    g, m1, m2 = col(k), col(k, lambda c: c['muestra'] == 1), col(k, lambda c: c['muestra'] == 2)
    descriptivos.append({
        'clave': k, 'indice': etiqueta, 'n': len(g),
        'media': round(statistics.mean(g), 2), 'de': round(statistics.stdev(g), 2),
        'mediaM1': round(statistics.mean(m1), 2), 'mediaM2': round(statistics.mean(m2), 2),
        'diferencia': round(statistics.mean(m2) - statistics.mean(m1), 2),
        'nM1': len(m1), 'nM2': len(m2),
    })
print('medias:', [(d['clave'], d['media']) for d in descriptivos])

# correlaciones por pares (usando los casos con ambos valores presentes)
matriz = {}
for a, _ in INDICES:
    matriz[a] = {}
    for b, _ in INDICES:
        pares = [(c[a], c[b]) for c in casos if c[a] is not None and c[b] is not None]
        matriz[a][b] = round(pearson([p[0] for p in pares], [p[1] for p in pares]), 4)
print('r apoyo~dependencia =', matriz['apoyo']['dependencia'])

def r_muestra(m):
    pares = [(c['apoyo'], c['dependencia']) for c in casos if c['muestra'] == m]
    return round(pearson([p[0] for p in pares], [p[1] for p in pares]), 4)
print('r M1 =', r_muestra(1), ' r M2 =', r_muestra(2))

# --- Prueba t de Welch (dos colas) para contrastar M1 vs M2 ---
def betacf(a, b, x):
    qab, qap, qam = a + b, a + 1.0, a - 1.0
    c, d = 1.0, 1.0 - qab * x / qap
    if abs(d) < 1e-30: d = 1e-30
    d = 1.0 / d; h = d
    for m in range(1, 200):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < 1e-30: d = 1e-30
        c = 1.0 + aa / c
        if abs(c) < 1e-30: c = 1e-30
        d = 1.0 / d; h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < 1e-30: d = 1e-30
        c = 1.0 + aa / c
        if abs(c) < 1e-30: c = 1e-30
        d = 1.0 / d
        de = d * c; h *= de
        if abs(de - 1.0) < 3e-12: break
    return h

def betainc(a, b, x):
    if x <= 0: return 0.0
    if x >= 1: return 1.0
    lbeta = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b)
    front = math.exp(lbeta + a * math.log(x) + b * math.log(1 - x))
    if x < (a + 1) / (a + b + 2):
        return front * betacf(a, b, x) / a
    return 1.0 - front * betacf(b, a, 1 - x) / b

def welch(xs, ys):
    n1, n2 = len(xs), len(ys)
    m1, m2 = statistics.mean(xs), statistics.mean(ys)
    v1, v2 = statistics.variance(xs), statistics.variance(ys)
    se2 = v1 / n1 + v2 / n2
    t = (m1 - m2) / math.sqrt(se2)
    gl = se2 ** 2 / ((v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1))
    p = betainc(gl / 2, 0.5, gl / (gl + t * t))
    return t, gl, p

comparacion = []
for k, etiqueta in INDICES:
    m1 = col(k, lambda c: c['muestra'] == 1)
    m2 = col(k, lambda c: c['muestra'] == 2)
    t, gl, p = welch(m1, m2)
    comparacion.append({
        'clave': k, 'indice': etiqueta,
        'mediaM1': round(statistics.mean(m1), 2), 'mediaM2': round(statistics.mean(m2), 2),
        'diferencia': round(statistics.mean(m2) - statistics.mean(m1), 2),
        't': round(t, 3), 'gl': round(gl, 1), 'p': round(p, 4), 'difieren': p < 0.05,
    })
print('p calculados:', [(c['clave'], c['p']) for c in comparacion])

hoja4 = {r[0]: r[4] for r in wb['4. Comparación'].iter_rows(min_row=6, max_row=10, values_only=True)}
print('p de la hoja 4:', hoja4)

# --- Distribucion por nivel global ---
NIVELES = ['mínimo', 'leve', 'moderado', 'marcado']
distribucion = []
for niv in NIVELES:
    g = [c for c in casos if c['nivel'] == niv]
    n1 = [c for c in g if c['muestra'] == 1]
    n2 = [c for c in g if c['muestra'] == 2]
    distribucion.append({
        'nivel': niv,
        'n': len(g), 'pct': round(100 * len(g) / 45, 1),
        'nM1': len(n1), 'pctM1': round(100 * len(n1) / 25, 1),
        'nM2': len(n2), 'pctM2': round(100 * len(n2) / 20, 1),
    })
print('distribucion:', [(d['nivel'], d['n'], d['pct']) for d in distribucion])

# --- Perfil por banda de edad ---
BANDAS = ['6-7', '8-9', '10-11', '12-13', '14']
bandas = []
for b in BANDAS:
    g = [c for c in casos if c['banda'] == b]
    bandas.append({
        'banda': b + (' años' if b != '14' else ' años'),
        'clave': b, 'n': len(g),
        'social': round(statistics.mean([c['social'] for c in g]), 2),
        'apoyo': round(statistics.mean([c['apoyo'] for c in g]), 2),
        'dependencia': round(statistics.mean([c['dependencia'] for c in g]), 2),
        'general': round(statistics.mean([c['general'] for c in g]), 2),
    })
print('bandas:', [(b['clave'], b['n'], b['social']) for b in bandas])

pares_fuertes = []
vistos = set()
for a, ea in INDICES:
    for b, eb in INDICES:
        if a == b or (b, a) in vistos:
            continue
        vistos.add((a, b))
        r = matriz[a][b]
        ar = abs(r)
        if ar >= 0.7:      intensidad = ('Negativa fuerte' if r < 0 else 'Positiva fuerte')
        elif ar >= 0.4:    intensidad = ('Negativa moderada' if r < 0 else 'Positiva moderada')
        elif ar >= 0.2:    intensidad = ('Negativa baja' if r < 0 else 'Positiva baja')
        else:              intensidad = 'Débil'
        pares_fuertes.append({'a': ea, 'b': eb, 'r': r, 'intensidad': intensidad})
pares_fuertes.sort(key=lambda p: -abs(p['r']))

salida = {
    'meta': {
        'n': 45,
        'nM1': 25, 'nM2': 20,
        'fechaM1': '30 de julio de 2026',
        'fechaM2': '4 al 13 de agosto de 2026',
        'edadMedia': round(statistics.mean([c['edad'] for c in casos]), 2),
        'edadDE': round(statistics.stdev([c['edad'] for c in casos]), 2),
        'nInatencion': len([c for c in casos if c['inatencion'] is not None]),
        'aplicadores': sorted({c['aplicador'] for c in casos}),
        'cortes': [
            {'nivel': 'mínimo', 'rango': 'menos de 25'},
            {'nivel': 'leve', 'rango': '25 a 44'},
            {'nivel': 'moderado', 'rango': '45 a 64'},
            {'nivel': 'marcado', 'rango': '65 o más'},
        ],
        'indices': [{'clave': k, 'etiqueta': e} for k, e in INDICES],
    },
    'casos': casos,
    'descriptivos': descriptivos,
    'distribucion': distribucion,
    'bandas': bandas,
    'correlaciones': {'matriz': matriz, 'pares': pares_fuertes,
                      'porMuestra': [{'muestra': 'Muestra 1', 'n': 25, 'r': r_muestra(1)},
                                     {'muestra': 'Muestra 2', 'n': 20, 'r': r_muestra(2)},
                                     {'muestra': 'Combinadas', 'n': 45, 'r': matriz['apoyo']['dependencia']}]},
    'comparacion': comparacion,
}

destino = os.path.join(RAIZ, 'modulos', 'ansiedad-infantil', 'datos', 'estudio.json')
with open(destino, 'w', encoding='utf-8') as fh:
    json.dump(salida, fh, ensure_ascii=False, indent=1)
print('escrito', destino)
print('edad M =', salida['meta']['edadMedia'], 'DE =', salida['meta']['edadDE'])
