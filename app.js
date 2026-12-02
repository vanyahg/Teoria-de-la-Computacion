"use strict";

/* Descripción formal de ejemplo (contenido de testMT.txt) */
const DEFAULT_DESCRIPTION = `###Máquina de Turing para sumar 1 en binario###
Q={q0,q1,q2}
Σ={0,1}
T={0,1}
q0=q0
B=%
F={q2}
δ (q0,0)=(q0,0,R)
δ (q0,1)=(q0,1,R)
δ (q0,%)=(q1,%,L)
δ (q1,1)=(q1,0,L)
δ (q1,%)=(q2,1,L)
δ (q1,0)=(q2,1,R)`;



/* Si un símbolo no está declarado pero su variante de mayúscula/minúscula sí,
   se usa la variante declarada (por ejemplo, Y pasa a y si T={...,y}). */
function emparejarSimbolo(simbolo, declarados) {
  if (!simbolo || !declarados || !declarados.length) return simbolo;
  if (declarados.includes(simbolo)) return simbolo;
  const variante = simbolo === simbolo.toLowerCase()
    ? simbolo.toUpperCase()
    : simbolo.toLowerCase();
  return declarados.includes(variante) ? variante : simbolo;
}

function parseDescription(text) {
  const warnings = [];
  const lineas = text.replace(/->/g, "=").split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  let titulo = "Máquina de Turing";
  const comentario = lineas.find(l => l.startsWith("#"));
  if (comentario) titulo = comentario.replace(/^#+\s*/, "").replace(/^#+\s*$/, "").trim() || titulo;

  function conjunto(clave) {
    const linea = lineas.find(l => new RegExp("^" + clave + "\\s*=", "i").test(l));
    if (!linea) return [];
    const parte = linea.match(/=\s*\{([^}]*)\}/);
    if (!parte) return [];
    return parte[1].split(",").map(s => s.trim()).filter(Boolean);
  }

  function valor(clave) {
    const linea = lineas.find(l => new RegExp("^" + clave + "\\s*=", "i").test(l));
    if (!linea) return null;
    const m = linea.match(/=\s*([^\s]+)/);
    return m ? m[1].trim() : null;
  }

  const Q = conjunto("Q");
  const sigma = conjunto("Σ").length ? conjunto("Σ") : conjunto("Sigma");
  const T = conjunto("T").length ? conjunto("T") : sigma;
  const start = valor("q0");
  const blank = valor("B");
  const finals = conjunto("F");

  const transiciones = new Map();
  const reglas = [];
  const cambiosSimbolo = new Set();
  const regexRegla = /^[δdDiI]\s*\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)\s*=\s*\(\s*([^,]+?)\s*,\s*([^,]+?)\s*,\s*([^)]+?)\s*\)\s*$/i;

  for (const linea of lineas) {
    const m = linea.match(regexRegla);
    if (!m) continue;
    const from = m[1].trim();
    const leerOriginal = m[2].trim();
    const next = m[3].trim();
    const escribirOriginal = m[4].trim();
    const read = emparejarSimbolo(leerOriginal, T);
    const write = emparejarSimbolo(escribirOriginal, T);
    if (read !== leerOriginal) cambiosSimbolo.add(`${leerOriginal}→${read}`);
    if (write !== escribirOriginal) cambiosSimbolo.add(`${escribirOriginal}→${write}`);
    const move = m[5].trim().toUpperCase();
    const key = from + "\u0000" + read;

    if (!["L", "R", "S"].includes(move)) {
      warnings.push(`Movimiento desconocido "${move}" en (${from}, ${read}). Se interpreta como S.`);
    }
    const regla = { from, read, next, write, move: ["L", "R", "S"].includes(move) ? move : "S" };
    reglas.push(regla);

    /* El simulador es determinista: si hay varias reglas para el mismo
       estado y símbolo, usa la primera. El diagrama sí dibuja todas. */
    if (!transiciones.has(key)) transiciones.set(key, regla);
  }

  if (!Q.length || !start || !blank || !finals.length || !reglas.length) {
    warnings.push("Faltan campos: Q, q0, B, F o reglas δ.");
  }

  return { titulo, Q, sigma, T, start, blank, finals, transiciones, reglas, cambiosSimbolo: [...cambiosSimbolo], warnings };
}

/* ---------- Simulador de una cinta determinista ---------- */

function textoCinta(map, head, blank) {
  const indices = [...map.keys()];
  if (!indices.length) indices.push(head);
  const min = Math.min(...indices, head);
  const max = Math.max(...indices, head);
  const partes = [];
  for (let i = min; i <= max; i++) {
    const simbolo = map.has(i) ? map.get(i) : blank;
    partes.push(i === head ? `[${simbolo}]` : simbolo);
  }
  return partes.join("");
}

function resultadoCinta(map, blank) {
  const indices = [...map.keys()].filter(i => map.get(i) !== blank);
  if (!indices.length) return "";
  const min = Math.min(...indices);
  const max = Math.max(...indices);
  let salida = "";
  for (let i = min; i <= max; i++) salida += map.has(i) ? map.get(i) : blank;
  return salida;
}

function simulate(machine, entrada, maxSteps = 2000) {
  const cinta = new Map();
  [...entrada].forEach((s, i) => cinta.set(i, emparejarSimbolo(s, machine.T || [])));

  let cabeza = 0;
  let estado = machine.start;
  const pasos = [];
  let razon = "Límite de pasos alcanzado";

  for (let n = 1; n <= maxSteps; n++) {
    const lee = cinta.has(cabeza) ? cinta.get(cabeza) : machine.blank;
    const regla = machine.transiciones.get(estado + "\u0000" + lee);

    if (!regla) {
      razon = `Sin transición para (${estado}, ${lee})`;
      break;
    }

    if (regla.write === machine.blank) cinta.delete(cabeza);
    else cinta.set(cabeza, regla.write);

    const desplazamiento = regla.move === "L" ? -1 : regla.move === "R" ? 1 : 0;
    cabeza += desplazamiento;
    estado = regla.next;

    pasos.push({
      n,
      estado: regla.from,
      lee,
      regla: `δ(${regla.from},${lee})=(${regla.next},${regla.write},${regla.move})`,
      escribe: regla.write,
      mueve: regla.move,
      nuevoEstado: regla.next,
      cabeza,
      cinta: new Map(cinta),
      cintaTexto: textoCinta(cinta, cabeza, machine.blank)
    });

    if (machine.finals.includes(estado)) {
      razon = "Estado final alcanzado";
      break;
    }
  }

  return {
    pasos,
    cinta,
    cabeza,
    estado,
    razon,
    resultado: resultadoCinta(cinta, machine.blank)
  };
}

/* ---------- Diagrama tipo JFLAP, generado desde la descripción ---------- */

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs) {
  const elemento = document.createElementNS(SVG_NS, tag);
  for (const clave in attrs) elemento.setAttribute(clave, attrs[clave]);
  return elemento;
}

function lineasEtiqueta(texto) {
  return String(texto).split("\n");
}

function anchoEtiqueta(texto) {
  const largo = Math.max(...lineasEtiqueta(texto).map(linea => linea.length));
  return Math.max(34, largo * 7.2 + 16);
}

function altoEtiqueta(texto) {
  return lineasEtiqueta(texto).length * 16 + 8;
}

function textoTransicion(t) {
  return `${t.read}→${t.write},${t.move}`;
}

/* Posiciones a lo largo de una arista para repartir varias etiquetas. */
function valoresEtiqueta(n) {
  if (n <= 1) return [0.5];
  const separacion = Math.min(0.3, 0.6 / (n - 1));
  return Array.from({ length: n }, (_, k) =>
    Math.min(0.8, Math.max(0.2, 0.5 + (k - (n - 1) / 2) * separacion))
  );
}

function etiquetaSvg(x, y, texto, activa) {
  const grupo = svgEl("g", { class: "etiqueta" + (activa ? " activa" : "") });
  const ancho = anchoEtiqueta(texto);
  const alto = altoEtiqueta(texto);
  grupo.appendChild(svgEl("rect", {
    x: x - ancho / 2, y: y - alto / 2, width: ancho, height: alto, rx: 5,
    fill: "#ffffff", stroke: activa ? "#2563eb" : "#cbd5e1"
  }));
  const lineas = lineasEtiqueta(texto);
  const y0 = y - ((lineas.length - 1) * 16) / 2 + 1;
  lineas.forEach((linea, i) => {
    const et = svgEl("text", { x, y: y0 + i * 16 });
    et.textContent = linea;
    grupo.appendChild(et);
  });
  return grupo;
}

function normalizar(v) {
  const largo = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / largo, y: v.y / largo };
}

function puntoCurva(a, c, b, t) {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y
  };
}

function puntoCurvaCubica(a, c1, c2, b, t) {
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y
  };
}

/* Construye una arista curva entre dos estados con una comba dada. */
function curvaConComba(a, b, nor, comba, radio) {
  const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const control = { x: medio.x + nor.x * comba * 2, y: medio.y + nor.y * comba * 2 };
  const dirInicio = normalizar({ x: control.x - a.x, y: control.y - a.y });
  const dirFin = normalizar({ x: b.x - control.x, y: b.y - control.y });
  return {
    inicio: { x: a.x + dirInicio.x * radio, y: a.y + dirInicio.y * radio },
    fin: { x: b.x - dirFin.x * radio, y: b.y - dirFin.y * radio },
    control
  };
}

/* Cuenta cuántos estados (distintos del origen y destino) atraviesa una curva. */
function estadosQueToca(curva, nodos, radio, ignorar) {
  let cuenta = 0;
  for (let t = 0.12; t <= 0.88; t += 0.08) {
    const p = puntoCurva(curva.inicio, curva.control, curva.fin, t);
    for (const nodo of nodos) {
      if (ignorar.has(nodo.estado)) continue;
      if (Math.hypot(p.x - nodo.pos.x, p.y - nodo.pos.y) < radio + 9) cuenta++;
    }
  }
  return cuenta;
}

function seSolapan(a, b, margen) {
  const m = margen || 0;
  return !(a.x + a.w / 2 + m < b.x - b.w / 2 ||
           a.x - a.w / 2 - m > b.x + b.w / 2 ||
           a.y + a.h / 2 + m < b.y - b.h / 2 ||
           a.y - a.h / 2 - m > b.y + b.h / 2);
}

function tocaNodo(rect, nodo, radio) {
  const cercaX = Math.max(rect.x - rect.w / 2, Math.min(nodo.x, rect.x + rect.w / 2));
  const cercaY = Math.max(rect.y - rect.h / 2, Math.min(nodo.y, rect.y + rect.h / 2));
  return Math.hypot(cercaX - nodo.x, cercaY - nodo.y) < radio + 4;
}

function colocarEtiquetaRect(candidatos, ancho, alto, ocupados, nodos, radio) {
  for (const candidato of candidatos) {
    const rect = { x: candidato.x, y: candidato.y, w: ancho, h: alto };
    if (ocupados.some(otro => seSolapan(rect, otro, 3))) continue;
    if (nodos.some(nodo => tocaNodo(rect, nodo.pos, radio))) continue;
    ocupados.push(rect);
    return rect;
  }

  const base = candidatos[0];
  const rect = { x: base.x, y: base.y, w: ancho, h: alto };
  ocupados.push(rect);
  return rect;
}

/* Busca un hueco para la etiqueta y evita que se encime con otras o con los estados. */
function ubicarEtiqueta(x, y, texto, ocupados, nodos, radio, empuje) {
  const ancho = anchoEtiqueta(texto);
  const alto = altoEtiqueta(texto);
  const dir = normalizar(empuje || { x: 0, y: -1 });
  const candidatos = [{ x, y }];

  for (const d of [20, -20, 40, -40, 60, -60, 82, -82, 104, -104]) {
    candidatos.push({ x: x + dir.x * d, y: y + dir.y * d });
  }
  for (const d of [24, -24, 48, -48, 72, -72]) {
    candidatos.push({ x, y: y + d });
    candidatos.push({ x: x + d, y });
  }

  return colocarEtiquetaRect(candidatos, ancho, alto, ocupados, nodos, radio);
}

/* Para aristas curvas: prueba varios puntos sobre la propia flecha antes de despegarla. */
function ubicarEtiquetaCurva(puntos, texto, ocupados, nodos, radio, empuje) {
  const ancho = anchoEtiqueta(texto);
  const alto = altoEtiqueta(texto);
  const dir = normalizar(empuje || { x: 0, y: -1 });
  const candidatos = [];

  for (const punto of puntos) {
    candidatos.push({ x: punto.x, y: punto.y });
    for (const d of [16, -16, 32, -32, 48, -48]) {
      candidatos.push({ x: punto.x + dir.x * d, y: punto.y + dir.y * d });
    }
  }

  return colocarEtiquetaRect(candidatos, ancho, alto, ocupados, nodos, radio);
}

/* Rejilla con márgenes amplios: hasta 4 estados por fila y filas incompletas centradas. */
function calcularDisposicion(estados, inicio, maxLoops, anchoEtiquetaMax) {
  const orden = inicio && estados.includes(inicio)
    ? [inicio, ...estados.filter(estado => estado !== inicio)]
    : [...estados];
  const n = orden.length;
  const maquinaGrande = n > 8;
  const baseX = maquinaGrande ? 290 : 250;
  const GAP_X = Math.max(baseX, (anchoEtiquetaMax || 0) + 140);   // separación horizontal entre estados
  const GAP_Y = maquinaGrande ? 260 : 225;   // separación vertical entre filas
  const MARGEN_X = maquinaGrande ? 135 : 120;
  const radio = n <= 6 ? 36 : 34;
  const y0 = 130 + Math.max(0, (maxLoops || 1) - 1) * 48;

  const filas = Math.ceil(n / 4);
  const columnas = Math.ceil(n / filas);
  const anchoRejilla = (columnas - 1) * GAP_X;
  const ancho = Math.max(620, MARGEN_X * 2 + anchoRejilla);
  const inicioX = (ancho - anchoRejilla) / 2;
  const posiciones = new Map();

  orden.forEach((estado, i) => {
    const fila = Math.floor(i / columnas);
    const col = i % columnas;
    const enFila = Math.min(columnas, n - fila * columnas);
    const centrado = (anchoRejilla - (enFila - 1) * GAP_X) / 2;
    posiciones.set(estado, {
      x: inicioX + centrado + col * GAP_X,
      y: y0 + fila * GAP_Y,
      fila,
      col
    });
  });

  return {
    orden, posiciones, radio, modo: "rejilla",
    centro: { x: ancho / 2, y: y0 + ((filas - 1) * GAP_Y) / 2 },
    ancho,
    alto: y0 + (filas - 1) * GAP_Y + 90
  };
}

function dibujarDiagrama(maquina, estadoActual, reglaActiva, contenedor) {
  if (!maquina || !contenedor) return;

  const transiciones = maquina.reglas && maquina.reglas.length
    ? maquina.reglas
    : [...maquina.transiciones.values()];

  /* Estados de Q más cualquiera que aparezca en las reglas */
  const estados = [];
  const agregar = s => { if (s && !estados.includes(s)) estados.push(s); };
  maquina.Q.forEach(agregar);
  if (maquina.start) agregar(maquina.start);
  maquina.finals.forEach(agregar);
  for (const t of transiciones) { agregar(t.from); agregar(t.next); }
  if (!estados.length) { contenedor.innerHTML = ""; return; }

  const loopsPorEstado = new Map();
  for (const t of transiciones) {
    if (t.from === t.next) loopsPorEstado.set(t.from, (loopsPorEstado.get(t.from) || 0) + 1);
  }
  const maxLoops = Math.max(0, ...loopsPorEstado.values());

  const grupos = new Map();
  for (const t of transiciones) {
    const clave = t.from + "\u0000" + t.next;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(t);
  }
  const anchoEtiquetaMax = Math.max(0, ...transiciones.map(t => anchoEtiqueta(textoTransicion(t))));

  const disposicion = calcularDisposicion(estados, maquina.start, maxLoops, anchoEtiquetaMax);
  const { posiciones, radio, centro } = disposicion;
  const nodos = [...posiciones.entries()].map(([estado, pos]) => ({ estado, pos }));

  const ocupados = [];
  const trazos = [];
  const etiquetas = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  function ampliar(x, y) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }

  for (const nodo of nodos) {
    ampliar(nodo.pos.x - radio, nodo.pos.y - radio);
    ampliar(nodo.pos.x + radio, nodo.pos.y + radio);
  }

  for (const grupo of grupos.values()) {
    const primera = grupo[0];
    const a = posiciones.get(primera.from);
    const b = posiciones.get(primera.next);
    if (!a || !b) continue;

    const activaGrupo = grupo.some(t => reglaActiva && reglaActiva.from === t.from && reglaActiva.read === t.read);

    /* Auto-transiciones: una sola flecha por estado, con todas sus reglas juntas. */
    if (primera.from === primera.next) {
      let u = normalizar({ x: a.x - centro.x, y: a.y - centro.y });
      if (!Number.isFinite(u.x) || Math.hypot(a.x - centro.x, a.y - centro.y) < 1) {
        u = { x: 0, y: -1 };
      }
      const p = { x: -u.y, y: u.x };
      const angulo = Math.atan2(u.y, u.x);
      const apertura = 0.62;
      const altura = 66 + Math.max(0, grupo.length - 1) * 10;
      const inicio = {
        x: a.x + radio * Math.cos(angulo + apertura),
        y: a.y + radio * Math.sin(angulo + apertura)
      };
      const fin = {
        x: a.x + radio * Math.cos(angulo - apertura),
        y: a.y + radio * Math.sin(angulo - apertura)
      };
      const c1 = {
        x: inicio.x + u.x * altura + p.x * radio * 0.95,
        y: inicio.y + u.y * altura + p.y * radio * 0.95
      };
      const c2 = {
        x: fin.x + u.x * altura - p.x * radio * 0.95,
        y: fin.y + u.y * altura - p.y * radio * 0.95
      };
      const d = `M ${inicio.x} ${inicio.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${fin.x} ${fin.y}`;
      trazos.push({ d, activa: activaGrupo });
      const valores = valoresEtiqueta(grupo.length);
      grupo.forEach((t, k) => {
        const texto = textoTransicion(t);
        const punto = puntoCurvaCubica(inicio, c1, c2, fin, valores[k]);
        const rect = ubicarEtiqueta(
          punto.x + u.x * 14,
          punto.y + u.y * 14,
          texto, ocupados, nodos, radio, u
        );
        const activa = !!reglaActiva && reglaActiva.from === t.from && reglaActiva.read === t.read;
        etiquetas.push({ rect, texto, activa });
        ampliar(rect.x - rect.w / 2, rect.y - rect.h / 2);
        ampliar(rect.x + rect.w / 2, rect.y + rect.h / 2);
      });
      for (const punto of [inicio, fin, c1, c2]) ampliar(punto.x, punto.y);
      continue;
    }

    /* Aristas entre estados distintos: una sola flecha por par, con todas sus reglas. */
    const dir = normalizar({ x: b.x - a.x, y: b.y - a.y });
    const nor = { x: -dir.y, y: dir.x };
    const claveReversa = primera.next + "\u0000" + primera.from;
    const hayReversa = grupos.has(claveReversa);

    let comba;
    if (a.fila === b.fila) {
      /* Misma fila: arco amplio para no cruzar los estados intermedios.
         Con flechas de ida y vuelta, una va por arriba y la otra por abajo. */
      const distancia = Math.abs(b.col - a.col);
      const base = (hayReversa ? 34 : 0) + (distancia > 1 ? 44 + 18 * (distancia - 1) : 0);
      comba = -base;
    } else {
      /* Filas separadas: curva extra si hay filas de por medio. */
      const salto = Math.abs(b.fila - a.fila);
      if (hayReversa) {
        comba = 58;
      } else if (salto > 1) {
        const signo = a.col === b.col
          ? (a.col % 2 === 0 ? 1 : -1)
          : (dir.x >= 0 ? 1 : -1);
        comba = 48 * signo;
      } else {
        comba = 0;
      }
    }

    /* Prueba varias combas y se queda con la que no atraviese otros estados. */
    const ignorar = new Set([primera.from, primera.next]);
    const magnitud = Math.abs(comba);
    const signoBase = comba === 0 ? 1 : Math.sign(comba);
    const pruebas = [];
    const agregarPrueba = valor => { if (!pruebas.includes(valor)) pruebas.push(valor); };
    for (const extra of [0, 80, 160, 240, 320]) {
      agregarPrueba(signoBase * (magnitud + extra));
      if (!hayReversa) agregarPrueba(-signoBase * (magnitud + extra));
    }
    pruebas.sort((x, y) => Math.abs(x - comba) - Math.abs(y - comba));

    let elegida = comba;
    let curva = curvaConComba(a, b, nor, comba, radio);
    let menosChoques = estadosQueToca(curva, nodos, radio, ignorar);
    for (const prueba of pruebas) {
      if (menosChoques === 0) break;
      const candidata = curvaConComba(a, b, nor, prueba, radio);
      const choques = estadosQueToca(candidata, nodos, radio, ignorar);
      if (choques < menosChoques) {
        menosChoques = choques;
        elegida = prueba;
        curva = candidata;
      }
    }
    comba = elegida;
    const { inicio, fin, control } = curva;

    const d = `M ${inicio.x} ${inicio.y} Q ${control.x} ${control.y} ${fin.x} ${fin.y}`;
    trazos.push({ d, activa: activaGrupo });

    const valores = valoresEtiqueta(grupo.length);
    const lado = comba >= 0 ? 1 : -1;
    const empuje = { x: nor.x * lado, y: nor.y * lado };
    grupo.forEach((t, k) => {
      const texto = textoTransicion(t);
      const base = valores[k];
      const puntosEtiqueta = [0, 0.04, -0.04, 0.08, -0.08, 0.12, -0.12]
        .map(dt => Math.min(0.88, Math.max(0.12, base + dt)))
        .map(v => puntoCurva(inicio, control, fin, v));
      const rect = ubicarEtiquetaCurva(puntosEtiqueta, texto, ocupados, nodos, radio, empuje);
      const activa = !!reglaActiva && reglaActiva.from === t.from && reglaActiva.read === t.read;
      etiquetas.push({ rect, texto, activa });
      ampliar(rect.x - rect.w / 2, rect.y - rect.h / 2);
      ampliar(rect.x + rect.w / 2, rect.y + rect.h / 2);
    });
    for (const puntoCurvaAux of [inicio, fin, control]) {
      ampliar(puntoCurvaAux.x, puntoCurvaAux.y);
    }
  }

  /* Flecha de arranque. */
  const nodoInicio = posiciones.get(maquina.start);
  let flechaInicio = null;
  if (nodoInicio) {
    const x0 = Math.max(18, nodoInicio.x - radio - 58);
    flechaInicio = `M ${x0} ${nodoInicio.y} L ${nodoInicio.x - radio - 2} ${nodoInicio.y}`;
    ampliar(x0, nodoInicio.y);
    ampliar(nodoInicio.x - radio, nodoInicio.y);
  }

  const margen = 18;
  const vbX = minX - margen;
  const vbY = minY - margen;
  const vbW = Math.max(1, maxX - minX + margen * 2);
  const vbH = Math.max(1, maxY - minY + margen * 2);
  const svg = svgEl("svg", {
    viewBox: `${vbX} ${vbY} ${vbW} ${vbH}`,
    width: vbW,
    height: vbH,
    role: "img",
    "aria-label": "Diagrama de la máquina de Turing"
  });

  const defs = svgEl("defs", {});
  for (const [id, color] of [["punta", "#334155"], ["puntaActiva", "#2563eb"]]) {
    const marker = svgEl("marker", {
      id, viewBox: "0 0 10 10", refX: "9.2", refY: "5",
      markerWidth: "10", markerHeight: "10",
      markerUnits: "userSpaceOnUse", orient: "auto-start-reverse"
    });
    marker.appendChild(svgEl("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: color }));
    defs.appendChild(marker);
  }
  svg.appendChild(defs);

  if (flechaInicio) {
    svg.appendChild(svgEl("path", {
      d: flechaInicio, class: "conexion", "marker-end": "url(#punta)"
    }));
  }

  for (const trazo of trazos) {
    svg.appendChild(svgEl("path", {
      d: trazo.d,
      class: "conexion" + (trazo.activa ? " activa" : ""),
      "marker-end": trazo.activa ? "url(#puntaActiva)" : "url(#punta)"
    }));
  }

  for (const etiqueta of etiquetas) {
    svg.appendChild(etiquetaSvg(etiqueta.rect.x, etiqueta.rect.y, etiqueta.texto, etiqueta.activa));
  }

  /* Los estados van al final para que las flechas no tapen los círculos. */
  for (const nodo of nodos) {
    const p = nodo.pos;
    const esFinal = maquina.finals.includes(nodo.estado);
    const activo = nodo.estado === estadoActual;
    const grupo = svgEl("g", {
      class: "estado" + (esFinal ? " final" : "") + (activo ? " activo" : "")
    });
    grupo.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: radio }));
    if (esFinal) grupo.appendChild(svgEl("circle", { class: "interna", cx: p.x, cy: p.y, r: radio - 7 }));
    const texto = svgEl("text", { x: p.x, y: p.y + 1 });
    texto.textContent = nodo.estado;
    grupo.appendChild(texto);
    svg.appendChild(grupo);
  }

  contenedor.innerHTML = "";
  contenedor.appendChild(svg);
}

/* ---------- Interfaz gráfica ---------- */

if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  const ui = {
    archivo: $("archivo"), descripcion: $("descripcion"), cargar: $("cargar"),
    ejemplo: $("ejemplo"), estadoCarga: $("estadoCarga"), entrada: $("entrada"),
    reiniciar: $("reiniciar"), paso: $("paso"), ejecutar: $("ejecutar"), detener: $("detener"),
    estadoActual: $("estadoActual"), numPaso: $("numPaso"), resultado: $("resultado"),
    diagrama: $("diagrama"), cinta: $("cinta"), tabla: $("tabla").querySelector("tbody")
  };

  let maquina = null;
  let ejecucion = null;
  let pasoActual = 0;
  let temporizador = null;
  let temporizadorTexto = null;

  function mensaje(texto, tipo) {
    ui.estadoCarga.textContent = texto;
    ui.estadoCarga.className = "mensaje " + (tipo || "");
  }

  function resumenReglas() {
    const total = (maquina.reglas || []).length || maquina.transiciones.size;
    const cambios = (maquina.cambiosSimbolo || []).length
      ? ` Se unificó ${maquina.cambiosSimbolo.join(", ")}.`
      : "";
    return `${total} reglas.${cambios}`;
  }

  function cargarDescripcion(texto) {
    detener();
    maquina = parseDescription(texto);
    ui.descripcion.value = texto.split(/\r?\n/)
      .filter(linea => !linea.trim().startsWith("#"))
      .join("\n");
    mensaje(resumenReglas(), "ok");
    reiniciar();
  }

  function reiniciar() {
    detener();
    if (!maquina) return;
    ejecucion = simulate(maquina, ui.entrada.value.trim());
    pasoActual = 0;
    dibujar();
  }

  function detener() {
    if (temporizador) { clearInterval(temporizador); temporizador = null; }
  }

  function dibujar() {
    if (!maquina || !ejecucion) return;

    const paso = pasoActual > 0 ? ejecucion.pasos[pasoActual - 1] : null;
    const estado = paso ? paso.nuevoEstado : maquina.start;
    const cinta = paso ? new Map(paso.cinta) : new Map();
    if (!paso) [...ui.entrada.value.trim()].forEach((s, i) => cinta.set(i, s));
    const cabeza = paso ? paso.cabeza : 0;

    ui.estadoActual.textContent = estado;
    ui.numPaso.textContent = String(pasoActual);
    ui.resultado.textContent = pasoActual === ejecucion.pasos.length ? ejecucion.resultado : "-";

    dibujarDiagrama(maquina, estado, paso ? { from: paso.estado, read: paso.lee } : null, ui.diagrama);
    dibujarCinta(cinta, cabeza);
    dibujarTabla();
  }

  function dibujarCinta(cinta, cabeza) {
    ui.cinta.innerHTML = "";
    const indices = [...cinta.keys()];
    if (!indices.length) indices.push(cabeza);
    const min = Math.min(...indices, cabeza) - 2;
    const max = Math.max(...indices, cabeza) + 2;

    for (let i = min; i <= max; i++) {
      const celda = document.createElement("div");
      celda.className = "celda" + (i === cabeza ? " head" : "");
      const simbolo = document.createElement("span");
      simbolo.textContent = cinta.has(i) ? cinta.get(i) : maquina.blank;
      celda.appendChild(simbolo);
      if (i === cabeza) {
        const flechaCinta = document.createElement("span");
        flechaCinta.className = "flecha";
        flechaCinta.textContent = "▲";
        celda.appendChild(flechaCinta);
      }
      const indice = document.createElement("span");
      indice.className = "indice";
      indice.textContent = i;
      celda.appendChild(indice);
      ui.cinta.appendChild(celda);
    }
  }

  function dibujarTabla() {
    ui.tabla.innerHTML = "";
    ejecucion.pasos.slice(0, pasoActual).forEach(paso => {
      const fila = document.createElement("tr");
      if (paso.n === ejecucion.pasos.length) fila.className = "final";
      const valores = [paso.n, paso.estado, paso.lee, paso.escribe, paso.mueve, paso.nuevoEstado, paso.cintaTexto];
      valores.forEach(valor => {
        const celda = document.createElement("td");
        celda.textContent = valor;
        fila.appendChild(celda);
      });
      ui.tabla.appendChild(fila);
    });
  }

  ui.cargar.addEventListener("click", () => cargarDescripcion(ui.descripcion.value));
  ui.ejemplo.addEventListener("click", () => cargarDescripcion(DEFAULT_DESCRIPTION));
  ui.reiniciar.addEventListener("click", reiniciar);
  ui.entrada.addEventListener("input", reiniciar);

  // El diagrama se redibuja mientras se pega o se edita el texto
  ui.descripcion.addEventListener("input", () => {
    clearTimeout(temporizadorTexto);
    temporizadorTexto = setTimeout(() => {
      maquina = parseDescription(ui.descripcion.value);
      mensaje(resumenReglas(), "ok");
      reiniciar();
    }, 250);
  });

  ui.archivo.addEventListener("change", event => {
    const archivo = event.target.files[0];
    if (!archivo) return;
    const lector = new FileReader();
    lector.onload = () => cargarDescripcion(String(lector.result));
    lector.readAsText(archivo);
  });

  ui.paso.addEventListener("click", () => {
    detener();
    if (pasoActual < ejecucion.pasos.length) { pasoActual++; dibujar(); }
  });

  ui.ejecutar.addEventListener("click", () => {
    detener();
    temporizador = setInterval(() => {
      if (pasoActual >= ejecucion.pasos.length) { detener(); return; }
      pasoActual++;
      dibujar();
    }, 250);
  });

  ui.detener.addEventListener("click", detener);

  cargarDescripcion(DEFAULT_DESCRIPTION);

  // Modo demostración: ?auto=1 ejecuta la cinta completa al abrir la página
  if (new URLSearchParams(location.search).has("auto")) {
    setTimeout(() => ui.ejecutar.click(), 250);
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseDescription, simulate, DEFAULT_DESCRIPTION };
}
