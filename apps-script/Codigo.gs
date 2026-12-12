/**
 * Planilla "Control de Caja Diario": recibe lo que guarda la app (caja diaria y gastos fijos)
 * y lo escribe en una hoja por mes.
 *
 * Cada hoja de mes tiene:
 *   A:E  los días: fecha, ventas, gastos, resultado y acumulado  -> ventas y gastos los escribe la app
 *   G:H  impuestos y servicios (gastos fijos)                    -> lo escribe la app
 *   J:K  resumen del mes                                         -> fórmulas
 *   M:N  gastos personales                                       -> lo cargás vos; la app NUNCA lo toca
 *
 * El menú "Caja" (arriba, al lado de Ayuda) aplica el diseño y la estructura a las hojas que ya
 * existían y las ordena por mes, sin tocar lo cargado.
 *
 * IMPORTANTE al publicar un cambio: Implementar > Administrar implementaciones > lápiz (editar)
 * > Versión: "Nueva versión" > Implementar. Así el link sigue siendo el mismo y la app no se entera.
 * (Si se usa "Nueva implementación" el link cambia y la app deja de escribir en la planilla.)
 */

var FILA_TOTAL = 34;        // fila del total (días 1 a 31 en las filas 3 a 33)
var MAX_FIJOS = 18;         // gastos fijos: filas 3 a 20, total en la 21
var FORMATO_PLATA = "$#,##0;-$#,##0";

// Colores: los de la app (tinta, gris, línea y el ámbar de la paleta)
var C = {
  tinta: "#1f2937",
  gris: "#6b7280",
  linea: "#e5e7eb",
  lineaFuerte: "#9ca3af",
  fondoTotal: "#f3f4f6",
  finde: "#f9fafb",
  ambar: "#f59e0b",
  ambarTinte: "#fef3c7",
  ambarTexto: "#92400e",
  negativo: "#dc2626",
};
var FUENTE = "Outfit";

var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];

// ---------- Lo que manda la app ----------

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    // Si los dos celulares guardan a la vez, se escribe de a uno
    lock.waitLock(20000);

    var data = JSON.parse(e.postData.contents);
    if (!data.month || !data.year || data.month === "undefined" || data.year === "undefined") {
      return responder({ result: "error", error: "Falta el mes o el año: no se escribe nada" });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var nombreHoja = data.month + " " + data.year;
    var sheet = ss.getSheetByName(nombreHoja) || crearHoja(ss, nombreHoja);

    // Gastos fijos del mes
    if (data.type === "monthly_fixed") {
      escribirFijos(sheet, data.expenses || []);
      return responder({ result: "success", type: "fixed" });
    }

    // El mes entero de una vez (para reenviar desde la app los días que falten o estén mal)
    if (data.type === "month") {
      (data.days || []).forEach(function (d) {
        escribirDia(sheet, d.dia, d.ventas, d.gastos);
      });
      if (data.expenses) escribirFijos(sheet, data.expenses);
      return responder({ result: "success", type: "month" });
    }

    // Un día
    var dia = data.dia || parseInt(String(data.fecha).split(" de ")[0], 10);
    escribirDia(sheet, dia, data.ventas, data.gastos);
    return responder({ result: "success", type: "daily" });
  } catch (error) {
    return responder({ result: "error", error: error.toString() });
  } finally {
    lock.releaseLock();
  }
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function escribirDia(sheet, dia, ventas, gastos) {
  dia = parseInt(dia, 10);
  if (!(dia >= 1 && dia <= 31)) throw new Error("Día inválido: " + dia);
  sheet.getRange(dia + 2, 2, 1, 2).setValues([[parseFloat(ventas) || 0, parseFloat(gastos) || 0]]);
}

function escribirFijos(sheet, gastos) {
  sheet.getRange(3, 7, MAX_FIJOS, 2).clearContent();
  var filas = gastos
    .filter(function (g) { return g && (g.n || parseFloat(g.v)); })
    .map(function (g) { return [g.n || "Sin detalle", parseFloat(g.v) || 0]; });

  // Si son más de los que entran, los últimos se juntan en "Otros" (antes se perdían)
  if (filas.length > MAX_FIJOS) {
    var resto = filas.slice(MAX_FIJOS - 1);
    var suma = resto.reduce(function (t, f) { return t + f[1]; }, 0);
    filas = filas.slice(0, MAX_FIJOS - 1).concat([["Otros (" + resto.length + ")", suma]]);
  }
  if (filas.length > 0) sheet.getRange(3, 7, filas.length, 2).setValues(filas);
}

// ---------- Estructura y diseño de una hoja de mes ----------

/** { mes: 1-12, anio } a partir del nombre de la hoja ("Diciembre 2026"), o null. */
function mesDeHoja(nombre) {
  var m = String(nombre).trim().toLowerCase().match(/^([a-záéíóúñ]+)\s+(\d{4})$/);
  if (!m) return null;
  var mes = MESES.indexOf(m[1]) + 1;
  return mes ? { mes: mes, anio: parseInt(m[2], 10) } : null;
}

function crearHoja(ss, nombreHoja) {
  var sheet = ss.insertSheet(nombreHoja);
  sheet.getRange("B2:C2").setValues([["Ventas", "Gastos"]]);
  armarEstructura(sheet);
  aplicarDiseno(sheet);
  ordenarHojas(ss);
  return sheet;
}

/**
 * Títulos, fechas y fórmulas. Nunca escribe en lo cargado:
 * B3:C33 (días), G3:H20 (gastos fijos) ni M3:N33 (gastos personales).
 */
function armarEstructura(sheet) {
  var nombre = sheet.getName();
  var fecha = mesDeHoja(nombre);
  sheet.getRange("A1:N2").breakApart();

  sheet.getRange("A1").setValue(nombre.charAt(0).toUpperCase() + nombre.slice(1));
  sheet.getRange("A2:E2").setValues([["Día", "Ventas", "Gastos", "Resultado", "Acumulado"]]);

  // Fecha de cada día (se ve "lun 1"), y resultado y acumulado solo en los días cargados
  var diasDelMes = fecha ? new Date(fecha.anio, fecha.mes, 0).getDate() : 31;
  var filas = [];
  for (var i = 1; i <= 31; i++) {
    var f = i + 2;
    var dia = i > diasDelMes ? "" : (fecha ? new Date(fecha.anio, fecha.mes - 1, i) : i);
    filas.push([dia, '=IF(COUNT(B' + f + ':C' + f + ')=0,"",B' + f + '-C' + f + ')',
      '=IF(D' + f + '="","",SUM(D$3:D' + f + '))']);
  }
  sheet.getRange(3, 1, 31, 1).setValues(filas.map(function (r) { return [r[0]]; }));
  sheet.getRange(3, 4, 31, 2).setValues(filas.map(function (r) { return [r[1], r[2]]; }));
  sheet.getRange("A34:E34").setValues([["Total", "=SUM(B3:B33)", "=SUM(C3:C33)", "=SUM(D3:D33)", ""]]);

  // Impuestos y servicios
  sheet.getRange("G1:H2").setValues([["Impuestos y servicios", ""], ["Detalle", "Monto"]]);
  sheet.getRange("G21:H21").setValues([["Total fijos", "=SUM(H3:H20)"]]);

  // Resumen: de lo que entró a lo que queda
  sheet.getRange("J1:K10").clearContent();
  sheet.getRange("J1:K9").setValues([
    ["Resumen del mes", ""],
    ["", ""],
    ["Ventas", "=B34"],
    ["− Gastos de los días", "=C34"],
    ["Caja del mes", "=K3-K4"],
    ["− Gastos fijos", "=H21"],
    ["Rendimiento del negocio", "=K5-K6"],
    ["− Gastos personales", "=N" + FILA_TOTAL],
    ["Te queda", "=K7-K8"],
  ]);

  // Gastos personales (solo los títulos y el total)
  sheet.getRange("M1:N2").setValues([["Gastos personales", ""], ["Detalle", "Monto"]]);
  sheet.getRange("M" + FILA_TOTAL + ":N" + FILA_TOTAL)
    .setValues([["Total personales", "=SUM(N3:N" + (FILA_TOTAL - 1) + ")"]]);
}

/** Solo formato: no cambia ningún valor. */
function aplicarDiseno(sheet) {
  var todo = sheet.getRange("A1:N40");
  todo.clearFormat();
  todo.setFontFamily(FUENTE).setFontSize(10).setFontColor(C.tinta).setVerticalAlignment("middle");
  sheet.setHiddenGridlines(true);
  sheet.setTabColor(C.ambar);
  sheet.setFrozenRows(2);

  // Anchos: tres bloques separados por columnas angostas
  [[1, 70], [2, 105], [3, 105], [4, 105], [5, 110], [6, 22], [7, 170], [8, 105], [9, 22],
   [10, 185], [11, 115], [12, 22], [13, 170], [14, 105]].forEach(function (c) {
    sheet.setColumnWidth(c[0], c[1]);
  });
  sheet.setRowHeight(1, 40);
  sheet.setRowHeights(2, 33, 24);

  // Títulos de cada bloque
  sheet.getRange("A1").setFontSize(18).setFontWeight("bold");
  ["G1", "J1", "M1"].forEach(function (a1) {
    sheet.getRange(a1).setFontSize(12).setFontWeight("bold");
  });

  // Encabezados de columna: chicos, grises, con una línea abajo
  ["A2:E2", "G2:H2", "M2:N2"].forEach(function (a1) {
    sheet.getRange(a1).setFontSize(9).setFontWeight("bold").setFontColor(C.gris)
      .setBorder(null, null, true, null, null, null, C.lineaFuerte, SpreadsheetApp.BorderStyle.SOLID);
  });
  sheet.getRange("B2:E2").setHorizontalAlignment("right");
  sheet.getRange("H2").setHorizontalAlignment("right");
  sheet.getRange("N2").setHorizontalAlignment("right");

  // Filas: solo una línea finita entre una y otra
  ["A3:E33", "G3:H20", "M3:N33"].forEach(function (a1) {
    sheet.getRange(a1).setBorder(null, null, true, null, null, true, C.linea, SpreadsheetApp.BorderStyle.SOLID);
  });
  sheet.getRange("A3:A33").setNumberFormat("ddd d").setFontColor(C.gris).setHorizontalAlignment("left");

  // Plata
  ["B3:E34", "H3:H21", "K3:K9", "N3:N" + FILA_TOTAL].forEach(function (a1) {
    sheet.getRange(a1).setNumberFormat(FORMATO_PLATA).setHorizontalAlignment("right");
  });

  // Totales: en negrita, con una línea arriba
  ["A34:E34", "G21:H21", "M" + FILA_TOTAL + ":N" + FILA_TOTAL].forEach(function (a1) {
    sheet.getRange(a1).setFontWeight("bold").setBackground(C.fondoTotal)
      .setBorder(true, null, null, null, null, null, C.tinta, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  });

  // Resumen: las restas en gris, los subtotales en negrita, "Te queda" resaltado
  sheet.getRange("J3:K9").setFontSize(11);
  ["J4:K4", "J6:K6", "J8:K8"].forEach(function (a1) { sheet.getRange(a1).setFontColor(C.gris); });
  ["J5:K5", "J7:K7"].forEach(function (a1) {
    sheet.getRange(a1).setFontWeight("bold")
      .setBorder(true, null, null, null, null, null, C.lineaFuerte, SpreadsheetApp.BorderStyle.SOLID);
  });
  sheet.getRange("J9:K9").setFontSize(14).setFontWeight("bold").setBackground(C.ambarTinte)
    .setFontColor(C.ambarTexto)
    .setBorder(true, null, null, null, null, null, C.ambar, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.setRowHeight(9, 34);

  // Reglas: negativos en rojo, fin de semana apenas sombreado y el día de hoy en ámbar
  var reglas = [
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied("=$A3=TODAY()")
      .setBackground(C.ambarTinte).setRanges([sheet.getRange("A3:E33")]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(0).setFontColor(C.negativo)
      .setRanges([sheet.getRange("B3:E34"), sheet.getRange("K3:K8")]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(0).setFontColor(C.negativo)
      .setBackground("#fee2e2").setRanges([sheet.getRange("K9")]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($A3<>"",WEEKDAY($A3,2)>5)')
      .setBackground(C.finde).setRanges([sheet.getRange("A3:E33")]).build(),
  ];
  sheet.setConditionalFormatRules(reglas);
}

/** Ordena las pestañas por fecha (las que no son de un mes quedan al final). */
function ordenarHojas(ss) {
  var hojas = ss.getSheets().map(function (s) {
    var f = mesDeHoja(s.getName());
    return { hoja: s, orden: f ? f.anio * 12 + f.mes : Infinity };
  });
  hojas.sort(function (a, b) { return a.orden - b.orden; });
  var activa = ss.getActiveSheet();
  hojas.forEach(function (h, i) {
    ss.setActiveSheet(h.hoja);
    ss.moveActiveSheet(i + 1);
  });
  ss.setActiveSheet(activa);
}

// ---------- Menú "Caja" ----------

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Caja")
    .addItem("Ir al mes actual", "irAlMesActual")
    .addItem("Aplicar el diseño a todas las hojas", "disenoTodas")
    .addItem("Aplicar el diseño a esta hoja", "disenoHojaActual")
    .addToUi();
  irAlMesActual();
}

/** Abre la hoja del mes en curso con el día de hoy seleccionado (si la hoja existe). */
function irAlMesActual() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hoy = new Date();
  var buscado = MESES[hoy.getMonth()] + " " + hoy.getFullYear();
  var hoja = ss.getSheets().filter(function (s) {
    return s.getName().trim().toLowerCase() === buscado;
  })[0];
  if (!hoja) return;
  ss.setActiveSheet(hoja);
  hoja.setActiveRange(hoja.getRange(hoy.getDate() + 2, 1));
}

function disenoHojaActual() {
  SpreadsheetApp.getUi().alert(prepararHoja(SpreadsheetApp.getActiveSheet()));
}

function disenoTodas() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lineas = ss.getSheets().map(function (s) { return s.getName() + ": " + prepararHoja(s); });
  ordenarHojas(ss);
  SpreadsheetApp.getUi().alert(lineas.join("\n") || "No encontré hojas de mes.");
}

function esHojaDeMes(sheet) {
  return sheet.getRange("B2").getValue() === "Ventas" && sheet.getRange("C2").getValue() === "Gastos";
}

/** Estructura y diseño nuevos. No toca la hoja si M:N tiene algo que no es la tabla personal. */
function prepararHoja(sheet) {
  if (!esHojaDeMes(sheet)) return "no es una hoja de mes, no se tocó";

  var titulo = String(sheet.getRange("M1").getValue()).toLowerCase();
  if (titulo !== "gastos personales") {
    var ocupado = sheet.getRange("M1:N" + FILA_TOTAL).getValues().some(function (fila) {
      return fila.some(function (celda) { return celda !== ""; });
    });
    if (ocupado) return "las columnas M y N tienen datos: no se tocó (movelos y probá de nuevo)";
  }

  armarEstructura(sheet);
  aplicarDiseno(sheet);
  return "listo";
}
