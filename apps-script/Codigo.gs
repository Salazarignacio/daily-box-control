/**
 * Planilla "Control de Caja Diario": recibe lo que guarda la app (caja diaria y gastos fijos)
 * y lo escribe en una hoja por mes.
 *
 * Cada hoja de mes tiene:
 *   A:E  los días (ventas, gastos, diferencia, acumulado)       -> lo escribe la app
 *   G:H  impuestos y servicios (gastos fijos)                    -> lo escribe la app
 *   J:K  resumen final                                           -> fórmulas
 *   M:N  gastos personales                                       -> lo cargás vos; la app NUNCA lo toca
 *
 * Para las hojas que ya existían, el menú "Caja" (arriba, al lado de Ayuda) agrega la tabla
 * de gastos personales y el resumen nuevo sin tocar lo que ya está cargado.
 *
 * IMPORTANTE al publicar un cambio: Implementar > Administrar implementaciones > lápiz (editar)
 * > Versión: "Nueva versión" > Implementar. Así el link sigue siendo el mismo y la app no se entera.
 * (Si se usa "Nueva implementación" el link cambia y la app deja de escribir en la planilla.)
 */

var FILA_TOTAL = 34;        // fila de "TOTAL MES" (días 1 a 31 en las filas 3 a 33)
var MAX_FIJOS = 18;         // gastos fijos: filas 3 a 20, total en la 21
var FORMATO_PLATA = "$#,##0";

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

// ---------- Estructura de una hoja de mes ----------

function crearHoja(ss, nombreHoja) {
  var sheet = ss.insertSheet(nombreHoja);

  var colores = ["#f87171", "#fb923c", "#fbbf24", "#4ade80", "#2dd4bf", "#38bdf8", "#818cf8", "#a78bfa", "#f472b6"];
  var colorAzar = colores[Math.floor(Math.random() * colores.length)];

  sheet.getRange("A1:E1").merge().setValue(nombreHoja.toUpperCase())
    .setBackground(colorAzar).setFontColor("white").setFontWeight("bold")
    .setHorizontalAlignment("center").setFontSize(14);

  sheet.getRange("A2:E2").setValues([["D", "Ventas", "Gastos", "Diferencia", "Acumulado"]])
    .setFontWeight("bold").setBackground("#f3f3f3").setHorizontalAlignment("center");

  // Días 1 a 31, con las fórmulas de diferencia y acumulado (en un solo paso, más rápido)
  var filas = [];
  for (var i = 1; i <= 31; i++) {
    var fila = i + 2;
    filas.push([i, "", "", "=B" + fila + "-C" + fila, i === 1 ? "=D" + fila : "=E" + (fila - 1) + "+D" + fila]);
  }
  sheet.getRange(3, 1, 31, 5).setValues(filas);

  sheet.getRange("A34").setValue("TOTAL MES");
  sheet.getRange("B34").setFormula("=SUM(B3:B33)");
  sheet.getRange("C34").setFormula("=SUM(C3:C33)");
  sheet.getRange("D34").setFormula("=SUM(D3:D33)");
  sheet.getRange("A34:E34").setFontWeight("bold").setBackground("#EFEFEF");

  // Impuestos y servicios
  sheet.getRange("G1:H1").merge().setValue("IMPUESTOS Y SERVICIOS")
    .setBackground("#475569").setFontColor("white").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.getRange("G2:H2").setValues([["Detalle", "Monto"]]).setFontWeight("bold");
  sheet.getRange("G21").setValue("TOTAL IMPUESTOS").setFontWeight("bold");
  sheet.getRange("H21").setFormula("=SUM(H3:H20)").setFontWeight("bold").setBackground("#fee2e2");

  sheet.getRange("A2:E34").setBorder(true, true, true, true, true, true);
  sheet.getRange("G1:H21").setBorder(true, true, true, true, true, true);
  sheet.getRange("B3:E34").setNumberFormat(FORMATO_PLATA);
  sheet.getRange("H3:H21").setNumberFormat(FORMATO_PLATA);

  armarPersonales(sheet);
  armarResumen(sheet);
  return sheet;
}

/** Tabla de gastos personales en M:N. La app no escribe acá: es tuya. */
function armarPersonales(sheet) {
  sheet.getRange("M1:N1").merge().setValue("GASTOS PERSONALES")
    .setBackground("#7c3aed").setFontColor("white").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.getRange("M2:N2").setValues([["Detalle", "Monto"]]).setFontWeight("bold");
  sheet.getRange("M" + FILA_TOTAL).setValue("TOTAL PERSONALES").setFontWeight("bold");
  sheet.getRange("N" + FILA_TOTAL).setFormula("=SUM(N3:N" + (FILA_TOTAL - 1) + ")")
    .setFontWeight("bold").setBackground("#ede9fe");
  sheet.getRange("M1:N" + FILA_TOTAL).setBorder(true, true, true, true, true, true);
  sheet.getRange("N3:N" + FILA_TOTAL).setNumberFormat(FORMATO_PLATA);
  sheet.setColumnWidth(13, 170);
}

/**
 * Resumen final:
 *   Caja acumulada          (lo que dejó el negocio en el mes)
 * − Gastos fijos            (impuestos y servicios)
 * = Rendimiento del negocio
 * − Gastos personales
 * = TE QUEDA
 */
function armarResumen(sheet) {
  var rango = sheet.getRange("J1:K7");
  rango.breakApart().clear();

  sheet.getRange("J1:K1").merge().setValue("RESUMEN FINAL")
    .setBackground("#1e293b").setFontColor("white").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.getRange("J2:K6").setValues([
    ["Caja acumulada", "=D34"],
    ["Gastos fijos", "=H21"],
    ["Rendimiento del negocio", "=K2-K3"],
    ["Gastos personales", "=N" + FILA_TOTAL],
    ["TE QUEDA", "=K4-K5"],
  ]);
  sheet.getRange("J4:K4").setFontWeight("bold");
  sheet.getRange("J6:K6").setFontWeight("bold").setFontSize(12);
  sheet.getRange("K6").setBackground("#dcfce7");
  sheet.getRange("J1:K6").setBorder(true, true, true, true, true, true);
  sheet.getRange("K2:K6").setNumberFormat(FORMATO_PLATA);
  sheet.setColumnWidth(10, 170);
}

// ---------- Menú "Caja" para las hojas que ya existían ----------

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Caja")
    .addItem("Agregar gastos personales a esta hoja", "agregarPersonalesHojaActual")
    .addItem("Agregar gastos personales a todas las hojas", "agregarPersonalesTodas")
    .addToUi();
}

function agregarPersonalesHojaActual() {
  var ui = SpreadsheetApp.getUi();
  var resultado = prepararHoja(SpreadsheetApp.getActiveSheet());
  ui.alert(resultado);
}

function agregarPersonalesTodas() {
  var ui = SpreadsheetApp.getUi();
  var lineas = SpreadsheetApp.getActiveSpreadsheet().getSheets()
    .filter(esHojaDeMes)
    .map(function (s) { return s.getName() + ": " + prepararHoja(s); });
  ui.alert(lineas.join("\n") || "No encontré hojas de mes.");
}

function esHojaDeMes(sheet) {
  return sheet.getRange("J1").getValue() === "RESUMEN FINAL" && sheet.getRange("A34").getValue() === "TOTAL MES";
}

/** Agrega la tabla personal y el resumen nuevo, solo si M:N está vacío (no pisa nada tuyo). */
function prepararHoja(sheet) {
  if (!esHojaDeMes(sheet)) return "no es una hoja de mes, no se tocó";
  if (sheet.getRange("M1").getValue() === "GASTOS PERSONALES") return "ya tenía gastos personales";

  var ocupado = sheet.getRange("M1:N" + FILA_TOTAL).getValues().some(function (fila) {
    return fila.some(function (celda) { return celda !== ""; });
  });
  if (ocupado) return "las columnas M y N tienen datos: no se tocó (movelos y probá de nuevo)";

  armarPersonales(sheet);
  armarResumen(sheet);
  return "listo";
}
