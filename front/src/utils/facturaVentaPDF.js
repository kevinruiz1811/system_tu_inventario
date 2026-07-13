import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getSaldo, sumAbonos, formatMoney, normalizeVenta } from "./ventasFinance";
import { api, extractValidationMessage } from "./api";

const COLORS = {
  primary: [0, 91, 154],
  accent: [255, 130, 6],
  text: [31, 41, 55],
  muted: [91, 102, 117],
  success: [25, 135, 84],
  warning: [220, 53, 69],
  divider: [227, 232, 238],
};

const ESTADO_LABEL = {
  pendiente: "Pendiente",
  parcial: "Parcial",
  atrasada: "Atrasada",
  pagada: "Pagada",
};

function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function safeFileName(s) {
  return String(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .toLowerCase();
}

/**
 * Genera y descarga la factura PDF de UNA venta específica.
 *
 * @param {object} venta   Venta normalizada (incluye items, cuotas, abonos, numero_factura)
 * @param {object} cliente {nombre, documento, telefono, direccion}
 */
export function generarFacturaVentaPDF(venta, cliente) {
  if (!venta.numero_factura) {
    throw new Error("La venta no tiene factura emitida.");
  }

  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

  // ───────────── header azul ─────────────
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 0, pageWidth, 90, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("SurtiHogar", margin, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Ventas a crédito · Sibaté", margin, 60);
  doc.text("TuInventario", margin, 74);

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("COMPROBANTE DE VENTA", pageWidth - margin, 38, { align: "right" });
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`No. ${venta.numero_factura}`, pageWidth - margin, 54, { align: "right" });
  doc.text(`Fecha: ${fmtDate(venta.fecha)}`, pageWidth - margin, 70, { align: "right" });

  // ───────────── datos del cliente ─────────────
  let y = 120;
  doc.setTextColor(...COLORS.text);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("CLIENTE", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(cliente?.nombre || "—", margin, y);
  y += 14;
  doc.setTextColor(...COLORS.muted);
  const linea1 = [
    cliente?.documento ? `Documento: ${cliente.documento}` : null,
    cliente?.telefono ? `Teléfono: ${cliente.telefono}` : null,
  ]
    .filter(Boolean)
    .join("    ·    ");
  if (linea1) {
    doc.text(linea1, margin, y);
    y += 12;
  }
  if (cliente?.direccion) {
    doc.text(`Dirección: ${cliente.direccion}`, margin, y);
    y += 12;
  }

  y += 8;

  // ───────────── tabla de items ─────────────
  doc.setDrawColor(...COLORS.divider);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.text);
  doc.text("PRODUCTOS / CONCEPTOS", margin, y);
  y += 4;

  const items = Array.isArray(venta.items) ? venta.items : [];
  autoTable(doc, {
    startY: y + 4,
    head: [["Producto / concepto", "Cant.", "Precio unit.", "Subtotal"]],
    body: items.length
      ? items.map((it) => [
          it.nombre,
          String(it.cantidad ?? 0),
          formatMoney(it.precio_unitario),
          formatMoney(it.subtotal ?? Number(it.cantidad) * Number(it.precio_unitario)),
        ])
      : [["Sin detalle de productos", "", "", formatMoney(venta.valor_total)]],
    theme: "grid",
    headStyles: {
      fillColor: COLORS.primary,
      textColor: 255,
      fontStyle: "bold",
      fontSize: 9,
    },
    bodyStyles: { fontSize: 9, textColor: COLORS.text },
    columnStyles: {
      1: { halign: "right", cellWidth: 40 },
      2: { halign: "right", cellWidth: 90 },
      3: { halign: "right", fontStyle: "bold", cellWidth: 100 },
    },
    margin: { left: margin, right: margin },
  });

  let cursorY = doc.lastAutoTable.finalY + 18;

  // ───────────── resumen financiero ─────────────
  const capital = Number(venta.valor_total) || 0;
  const interes = Number(venta.monto_interes_total) || 0;
  const totalAPagar = Number(venta.monto_a_pagar) || capital;
  const abonado = sumAbonos(venta.abonos);
  const saldo = getSaldo(venta);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.text);
  doc.text("RESUMEN FINANCIERO", margin, cursorY);
  cursorY += 14;

  const resumen = [
    ["Capital", formatMoney(capital)],
    ...(interes > 0
      ? [
          [
            `Interés (${venta.numero_cuotas || 0} cuotas · ${(
              Number(venta.tasa_interes_ea) * 100
            ).toFixed(2)}% E.A.)`,
            formatMoney(interes),
          ],
        ]
      : []),
    ["Total a pagar", formatMoney(totalAPagar)],
    ["Abonado a la fecha", formatMoney(abonado)],
    ["Saldo pendiente", formatMoney(saldo)],
  ];

  autoTable(doc, {
    startY: cursorY,
    body: resumen,
    theme: "plain",
    bodyStyles: { fontSize: 10, textColor: COLORS.text },
    columnStyles: {
      0: { cellWidth: 280, fontStyle: "normal", textColor: COLORS.muted },
      1: { halign: "right", fontStyle: "bold" },
    },
    margin: { left: margin, right: margin },
  });

  cursorY = doc.lastAutoTable.finalY + 8;

  // Saldo en color
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...(saldo > 0 ? COLORS.warning : COLORS.success));
  doc.text(
    saldo > 0 ? "Quedan cuotas pendientes" : "Esta venta está totalmente pagada",
    pageWidth - margin,
    cursorY,
    { align: "right" },
  );
  cursorY += 18;

  // ───────────── plan de cuotas (si aplica) ─────────────
  const cuotas = Array.isArray(venta.cuotas) ? venta.cuotas : [];
  if (cuotas.length > 0) {
    if (cursorY > 600) {
      doc.addPage();
      cursorY = 60;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.text);
    doc.text(`PLAN DE PAGO (${cuotas.length} cuotas)`, margin, cursorY);

    autoTable(doc, {
      startY: cursorY + 6,
      head: [["#", "Vencimiento", "Capital", "Interés", "Total", "Pagado", "Saldo", "Estado"]],
      body: cuotas.map((c) => {
        const tot = Number(c.monto_total) || 0;
        const pag = Number(c.monto_pagado) || 0;
        return [
          String(c.numero),
          fmtDate(c.fecha_vencimiento),
          formatMoney(c.monto_capital),
          formatMoney(c.monto_interes),
          formatMoney(tot),
          formatMoney(pag),
          formatMoney(Math.max(0, tot - pag)),
          ESTADO_LABEL[c.estado] || c.estado,
        ];
      }),
      theme: "striped",
      headStyles: {
        fillColor: COLORS.primary,
        textColor: 255,
        fontStyle: "bold",
        fontSize: 8,
      },
      bodyStyles: { fontSize: 8, textColor: COLORS.text },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 25, halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right", fontStyle: "bold" },
        5: { halign: "right" },
        6: { halign: "right" },
        7: { halign: "center" },
      },
      margin: { left: margin, right: margin },
    });
  }

  // ───────────── aviso DIAN (auditoría 3.3) ─────────────
  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 20;
  if (cursorY > 700) {
    doc.addPage();
    cursorY = 60;
  }
  doc.setDrawColor(...COLORS.divider);
  doc.setFillColor(255, 248, 240);
  doc.roundedRect(margin, cursorY, pageWidth - margin * 2, 36, 5, 5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.warning);
  doc.text("ESTE DOCUMENTO NO ES UNA FACTURA ELECTRÓNICA DIAN", margin + 10, cursorY + 15);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLORS.muted);
  doc.text(
    "Es un comprobante interno de venta, sin validez fiscal ante la DIAN.",
    margin + 10,
    cursorY + 27,
  );

  // ───────────── footer + número de página ─────────────
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      `Comprobante interno de venta (no es factura DIAN) · ${venta.numero_factura}   ·   Página ${i} de ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 20,
      { align: "center" },
    );
  }

  const fileName = `${safeFileName(venta.numero_factura)}_${safeFileName(cliente?.nombre || "cliente")}.pdf`;
  doc.save(fileName);
}

/**
 * Helper de alto nivel: si la venta aún no tiene factura emitida (típico en ventas
 * legacy creadas antes de Fase 5), llama al endpoint `emitir` y luego genera el PDF.
 * Si ya tiene número, genera el PDF directamente.
 *
 * @returns {Promise<{ok: true} | {ok: false, error: string}>}
 */
export async function descargarFacturaVenta(venta, cliente) {
  try {
    let ventaListaParaImprimir = venta;
    if (!venta.numero_factura) {
      const resp = await api.post(`/ventas/${venta.id}/factura/emitir`);
      ventaListaParaImprimir = normalizeVenta(resp.venta);
    }
    generarFacturaVentaPDF(ventaListaParaImprimir, cliente);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: extractValidationMessage(err) };
  }
}
