import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getSaldo, sumAbonos, formatMoney } from "./ventasFinance";

const COLORS = {
  primary: [0, 91, 154],
  accent: [255, 130, 6],
  text: [31, 41, 55],
  muted: [91, 102, 117],
  success: [25, 135, 84],
  warning: [220, 53, 69],
  divider: [227, 232, 238],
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

/**
 * Genera y descarga el PDF del estado de cuenta de un cliente.
 * @param {Object} cliente - {id,nombre,documento,telefono,direccion,cupo_credito}
 * @param {Array}  ventas  - ventas del cliente (ya normalizadas)
 */
export function generarEstadoCuentaPDF(cliente, ventas) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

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

  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text("ESTADO DE CUENTA", pageWidth - margin, 42, { align: "right" });
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Emitido: ${fmtDate(new Date().toISOString())}`, pageWidth - margin, 60, {
    align: "right",
  });

  let y = 120;
  doc.setTextColor(...COLORS.text);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(cliente.nombre || "Cliente", margin, y);

  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.muted);
  const datosLinea1 = [
    cliente.documento ? `Documento: ${cliente.documento}` : null,
    cliente.telefono ? `Teléfono: ${cliente.telefono}` : null,
  ]
    .filter(Boolean)
    .join("    ·    ");
  if (datosLinea1) {
    doc.text(datosLinea1, margin, y);
    y += 14;
  }
  if (cliente.direccion) {
    doc.text(`Dirección: ${cliente.direccion}`, margin, y);
    y += 14;
  }

  const cupo = Number(cliente.cupo_credito) || 0;
  const deuda = ventas.reduce((s, v) => s + getSaldo(v), 0);
  const totalComprado = ventas.reduce(
    (s, v) => s + (Number(v.valor_total) || 0),
    0,
  );
  const totalAbonado = ventas.reduce((s, v) => s + sumAbonos(v.abonos), 0);
  const ventasPendientes = ventas.filter((v) => getSaldo(v) > 0).length;

  y += 16;
  doc.setDrawColor(...COLORS.divider);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.text);
  doc.text("Resumen financiero", margin, y);

  y += 14;
  const cardW = (pageWidth - margin * 2 - 24) / 4;
  const cardH = 64;
  const cards = [
    { label: "DEUDA ACTUAL", value: formatMoney(deuda), color: COLORS.warning },
    { label: "CUPO", value: formatMoney(cupo), color: COLORS.primary },
    { label: "COMPRADO", value: formatMoney(totalComprado), color: COLORS.text },
    { label: "ABONADO", value: formatMoney(totalAbonado), color: COLORS.success },
  ];
  cards.forEach((c, i) => {
    const x = margin + i * (cardW + 8);
    doc.setDrawColor(...COLORS.divider);
    doc.setFillColor(250, 251, 253);
    doc.roundedRect(x, y, cardW, cardH, 6, 6, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(c.label, x + 10, y + 18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...c.color);
    doc.text(c.value, x + 10, y + 42);
  });
  y += cardH + 14;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLORS.muted);
  doc.text(
    `Ventas pendientes: ${ventasPendientes} de ${ventas.length} totales` +
      (cupo > 0
        ? `   ·   Cupo disponible: ${formatMoney(Math.max(0, cupo - deuda))}`
        : ""),
    margin,
    y,
  );
  y += 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.text);
  doc.text("Ventas a crédito", margin, y);
  y += 4;

  autoTable(doc, {
    startY: y + 4,
    head: [["Fecha", "Descripción", "Total", "Abonado", "Saldo", "Estado"]],
    body: ventas.length
      ? [...ventas]
          .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
          .map((v) => {
            const saldo = getSaldo(v);
            const abonado = sumAbonos(v.abonos);
            return [
              fmtDate(v.fecha),
              v.descripcion || "—",
              formatMoney(v.valor_total),
              formatMoney(abonado),
              formatMoney(saldo),
              saldo <= 0
                ? "Pagada"
                : v.tiene_mora
                  ? `En mora (${v.dias_mora || 0}d)`
                  : "Pendiente",
            ];
          })
      : [["—", "Sin ventas registradas", "", "", "", ""]],
    theme: "grid",
    headStyles: {
      fillColor: COLORS.primary,
      textColor: 255,
      fontStyle: "bold",
      fontSize: 9,
    },
    bodyStyles: { fontSize: 9, textColor: COLORS.text },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right", fontStyle: "bold" },
      5: { halign: "center" },
    },
    margin: { left: margin, right: margin },
  });

  let cursorY = doc.lastAutoTable.finalY + 24;

  // Resumen de mora: refleja la deuda REAL (saldo vencido + interés de mora) que el
  // cliente debe pagar para ponerse al día. Usa indicadores en vivo (dias_mora), no
  // el estado persistido. Antes este documento omitía la mora y subreportaba la deuda.
  let saldoVencidoTotal = 0;
  let interesMoraTotal = 0;
  let hayMora = false;
  for (const v of ventas) {
    if (Array.isArray(v.cuotas) && v.cuotas.length) {
      for (const c of v.cuotas) {
        const saldoC = Math.max(
          0,
          (Number(c.monto_total) || 0) - (Number(c.monto_pagado) || 0),
        );
        if (saldoC > 0 && Number(c.dias_mora) > 0) {
          hayMora = true;
          saldoVencidoTotal += saldoC;
          interesMoraTotal += Number(c.interes_mora) || 0;
        }
      }
    } else if (v.tiene_mora) {
      hayMora = true;
      saldoVencidoTotal += Math.max(0, getSaldo(v));
      interesMoraTotal += Number(v.interes_mora) || 0;
    }
  }

  if (hayMora) {
    if (cursorY > 690) {
      doc.addPage();
      cursorY = 60;
    }
    const montoAlDia = saldoVencidoTotal + interesMoraTotal;
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(220, 53, 69);
    doc.roundedRect(margin, cursorY, pageWidth - margin * 2, 40, 4, 4, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(176, 32, 42);
    doc.text("Cliente en mora — pagos vencidos", margin + 10, cursorY + 13);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.text);
    doc.text(
      `Saldo de cuotas vencidas: ${formatMoney(saldoVencidoTotal)}     Interés de mora acumulado: ${formatMoney(interesMoraTotal)}`,
      margin + 10,
      cursorY + 26,
    );
    doc.setFont("helvetica", "bold");
    doc.text(
      `Total para ponerse al día: ${formatMoney(montoAlDia)}`,
      margin + 10,
      cursorY + 36,
    );
    cursorY += 40 + 20;
  }

  const abonosFlat = ventas
    .flatMap((v) =>
      (v.abonos || []).map((a) => ({
        fecha: a.fecha,
        venta: v.descripcion,
        monto: Number(a.monto) || 0,
      })),
    )
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  if (cursorY > 680) {
    doc.addPage();
    cursorY = 60;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.text);
  doc.text("Historial de abonos", margin, cursorY);

  autoTable(doc, {
    startY: cursorY + 8,
    head: [["Fecha", "Aplicado a", "Monto"]],
    body: abonosFlat.length
      ? abonosFlat.map((a) => [fmtDate(a.fecha), a.venta || "—", formatMoney(a.monto)])
      : [["—", "Sin abonos registrados", ""]],
    theme: "striped",
    headStyles: {
      fillColor: COLORS.success,
      textColor: 255,
      fontStyle: "bold",
      fontSize: 9,
    },
    bodyStyles: { fontSize: 9, textColor: COLORS.text },
    columnStyles: { 2: { halign: "right", fontStyle: "bold" } },
    margin: { left: margin, right: margin },
  });

  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      `Página ${i} de ${pageCount}   ·   Documento generado por TuInventario`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 20,
      { align: "center" },
    );
  }

  const safeName = (cliente.nombre || "cliente")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .toLowerCase();
  const today = new Date().toISOString().slice(0, 10);
  doc.save(`estado_cuenta_${safeName}_${today}.pdf`);
}
