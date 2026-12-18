// Synthetic MyInvestor (Inversis) notification emails for parser tests.
//
// The markup mirrors the real emails: label cells in one table row, a row of
// decorative separator tables, then the value cells in the next row, with
// `&nbsp;EUR` after amounts and English-format numbers ("2,520.60"). Every
// name, account number, ISIN and amount here is made up.

import type { GmailEmail } from "@/types/import";

const GAP = '<td width="3%">&nbsp;</td>';

function separatorTable(): string {
  return [
    '<table style="font-size:2px" border="0" cellpadding="0" cellspacing="0">',
    "<tbody>",
    "<tr>",
    '<td class="lineaSombreadaComunicadosHechos">&nbsp;</td><td class="lineaSombreadaComunicadosHechos2">&nbsp;</td><td class="lineaSombreadaComunicadosHechos3">&nbsp;</td>',
    "</tr>",
    "</tbody>",
    "</table>",
  ].join("\r\n");
}

/** One block of labelled fields: label row, separator row, value row, blank row. */
export function fields(...pairs: Array<[label: string, value: string]>): string {
  const labels = pairs
    .map(([label]) => `<td valign="bottom" style="font-size:11px;"><strong>${label}</strong></td>`)
    .join(GAP);
  const lines = pairs
    .map(
      () =>
        `<td style="border-top:1px solid #e5e5e5" align="left" height="4px" valign="top">\r\n${separatorTable()}\r\n</td>`
    )
    .join('<td width="3%"></td>');
  const values = pairs
    .map(([, value]) => `<td style="font-size:11px;" valign="top">${value}</td>`)
    .join(GAP);
  const blank = pairs
    .map(() => '<td style="border-top:1px solid #e5e5e5" align="left" height="4px" valign="top">&nbsp;</td>')
    .join(GAP);
  return [`<tr>`, labels, `</tr>`, `<tr>`, lines, `</tr>`, `<tr>`, values, `</tr>`, `<tr>`, blank, `</tr>`].join(
    "\r\n"
  );
}

export function sectionTitle(title: string): string {
  return `<tr>\r\n<td height="8px" class="tituloEspecificoComunicadosHechosTd" colspan="7" align="left" valign="top"><span class="tituloEspecificoComunicadosHechosTdSpan">${title}</span></td>\r\n</tr>`;
}

/** Amount cell as the emails print it: "2,520.60&nbsp;EUR". */
export function eur(amount: string): string {
  return `${amount}&nbsp;EUR`;
}

/** Fund description cell: name, ISIN and managers on separate lines. */
export function fund(name: string, isin: string): string {
  return `${name}<br>C&oacute;digo ISIN: ${isin}<br>Entidad Gestora: TEST ASSET MANAGEMENT<br>Entidad Comercializadora: BANCO INVERSIS, S.A.`;
}

/** Full email document around the detail rows. */
export function inversisHtml(title: string, account: string, detailRows: string): string {
  return [
    '<html xmlns:fo="http://www.w3.org/1999/XSL/Format">',
    "<head>",
    `<title>${title}</title>`,
    '<style type="text/css">.texto {font-family: Verdana; font-size: 11px; color: #666666}</style>',
    "</head>",
    "<body>",
    "<div>",
    '<table class="recuadroTitulo" border="0" cellpadding="0" cellspacing="0" align="center" width="650">',
    "<tr>",
    "<td>",
    '<div class="tituloComunicadosHechos">',
    '<span class="tituloComunicadosHechosSpan">&gt;&gt;&gt;</span>&nbsp;',
    `\t\t\t\t<span class="tituloComunicadosHechosSpan2">\r\n\t\t\t\t\t&nbsp;${title}</span>`,
    "</div>",
    '<table class="datosPersonalesComunicadosHechosTable" align="center" border="0" cellpadding="0" cellspacing="0" width="650">',
    "<tbody>",
    '<tr>\r\n<td colspan="6"><span class="datosPersonalesComunicadosHechosSpan">DATOS PERSONALES</span></td>\r\n</tr>',
    '<tr>\r\n<td colspan="6" style="font-size:11px;"><strong>Titular</strong>\r\n\t\t\t\t\t\t&nbsp; TITULAR DE PRUEBA</td>\r\n</tr>',
    '<tr>\r\n<td style="font-size:11px;"><strong>Cta. asociada</strong>\r\n\t\t\t\t\t\t&nbsp; XXXX XXXX XXXX XXXX XXXX 0000</td><td>&nbsp;</td><td style="font-size:11px;"><strong>Divisa</strong>\r\n\t\t\t\t\t\t&nbsp; EUR</td>\r\n</tr>',
    `<tr>\r\n<td style="font-size:11px;"><strong>Pa&iacute;s</strong>\r\n\t\t\t\t\t\t&nbsp; </td><td>&nbsp;</td><td style="font-size:11px;"><strong>Cuenta</strong>\r\n\t\t\t\t\t\t&nbsp; \r\n\t\t\t\t\t\tXXXX-XXXX-XX-XXXXXX${account}</td>\r\n</tr>`,
    "</tbody>",
    "</table>",
    '<table style="clear:both;margin-top:7px" align="left" border="0" cellpadding="0" cellspacing="0" width="670">',
    "<tbody>",
    "<tr>",
    '<td class="tituloEspecificoComunicadosHechos" align="left" valign="top">',
    '<table class="fondoPieHechosSignificativosTabla" border="0" cellpadding="0" cellspacing="0">',
    "<tbody>",
    detailRows,
    "</tbody>",
    "</table>",
    "</td>",
    "</tr>",
    "</tbody>",
    "</table>",
    "</td>",
    "</tr>",
    "</table>",
    "</div>",
    "</body>",
    "</html>",
  ].join("\r\n");
}

let counter = 0;

export function email(subject: string, body: string, date = "2026-01-01T09:00:00Z"): GmailEmail {
  counter += 1;
  return {
    id: `msg-${counter}`,
    threadId: `thread-${counter}`,
    subject,
    date: new Date(date),
    body,
  };
}

// ── Securities (ETF/stock) purchase ─────────────────────────────────────────

export const etfBuy = email(
  "** MYINVESTOR **CONFIRMACIÓN DE OPERACIÓN DE VALORES : XXXXXX0001 # 03/03/2026 # COMPRA # TEST PHYSICAL GOLD ETC # TIT: 3 # PRE: 100.50 # 302.25 EUR",
  inversisHtml(
    "CONFIRMACI&Oacute;N DE OPERACI&Oacute;N DE VALORES",
    "0001",
    [
      sectionTitle("DETALLE OPERACI&Oacute;N"),
      fields(["Mercado", "XETRA (GERMANY)"], ["Valor", "TEST PHYSICAL GOLD ETC - TPG GR C&oacute;digo ISIN: IE00TEST0001"]),
      fields(["Operaci&oacute;n", "COMPRA"], ["Referencia Operaci&oacute;n", "100000001/1"]),
      fields(
        ["Fecha Operaci&oacute;n", "03/03/2026"],
        ["Fecha Valor", "05/03/2026"],
        ["Fecha y Hora Ejecuci&oacute;n", "03/03/2026 16:20:53"]
      ),
      fields(
        ["N&uacute;mero de t&iacute;tulos/Participaciones", "3"],
        ["Precio Bruto", eur("100.500")],
        ["Importe Bruto", eur("301.50")]
      ),
      fields(["Comisiones", eur("0.75")], ["Gastos", eur("0.00")], ["Tasas e Impuestos", eur("0.00")]),
      fields(
        ["Retenci&oacute;n Origen", eur("0.00")],
        ["Retenci&oacute;n Destino", eur("0.00")],
        ["Importe Efectivo Neto (1)", eur("302.25")]
      ),
    ].join("\r\n")
  )
);

// ── Fund subscription and redemption ────────────────────────────────────────

function fundOrder(op: string, date: string, isin: string, name: string, shares: string, nav: string, gross: string) {
  return inversisHtml(
    "CONFIRMACI&Oacute;N DE OPERACI&Oacute;N DE VALORES",
    "0001",
    [
      sectionTitle("DETALLE OPERACI&Oacute;N"),
      fields(["Valor", fund(name, isin)]),
      fields(["Operaci&oacute;n", op], ["Referencia Operaci&oacute;n", "100000002/1"]),
      fields(["Fecha Operaci&oacute;n", date], ["Fecha Valor", date]),
      fields(
        ["N&uacute;mero de t&iacute;tulos/Participaciones", shares],
        ["Precio Bruto", eur(nav)],
        ["Importe Bruto", eur(gross)]
      ),
      fields(["Comisiones", eur("0.00")], ["Gastos", eur("0.00")], ["Tasas e Impuestos", eur("0.00")]),
    ].join("\r\n")
  );
}

export const fundSubscription = email(
  "** MYINVESTOR **CONFIRMACIÓN DE OPERACIÓN DE VALORES : XXXXXX0001 # 09/11/2026 # SUSCRIPCION # TEST GLOBAL STOCK EUR # TIT: 10.5 # PRE: 50.00 # 525.00 EUR",
  fundOrder("SUSCRIPCION", "09/11/2026", "IE00TEST0002", "TEST GLOBAL STOCK EUR", "10.50", "50.0000", "525.00")
);

export const fundRedemption = email(
  "** MYINVESTOR **CONFIRMACIÓN DE OPERACIÓN DE VALORES : XXXXXX0001 # 23/10/2025 # REEMBOLSO # TEST MONEY MARKET C EUR # TIT: 2.5265 # PRE: 1000.10 # 2526.75 EUR",
  fundOrder("REEMBOLSO", "23/10/2025", "FR00TEST0003", "TEST MONEY MARKET C EUR", "2.5265", "1,000.1000", "2,526.75")
);

// ── Fund transfer (traspaso): one email per leg ─────────────────────────────

function transferHtml(op: string, date: string, shares: string, nav: string, amount: string, feeLabels: [string, string]) {
  return inversisHtml(
    "EJECUCION DE UNA ORDEN DE TRASPASO DE IIC",
    "0001",
    [
      fields(["Referencia Traspaso", "0000000000001"]),
      fields(
        ["Valor (Fondo Reembolsado)", fund("TEST MONEY MARKET C EUR", "FR00TEST0003")],
        ["Valor (Fondo Suscrito)", fund("TEST GLOBAL STOCK EUR", "IE00TEST0002")]
      ),
      sectionTitle("DETALLE OPERACI&Oacute;N"),
      fields(["Operaci&oacute;n", op]),
      fields(["Fecha Operaci&oacute;n", date], ["Fecha Valor", date]),
      fields(
        ["N&uacute;mero de Participaciones", shares],
        ["Valor Liquidativo", eur(nav)],
        ["Importe Bruto", eur(amount)]
      ),
      fields([feeLabels[0], eur("0.00")], [feeLabels[1], "&nbsp;EUR"], ["Importe Neto", eur(amount)]),
    ].join("\r\n")
  );
}

export const transferOut = email(
  "EJECUCION DE UNA ORDEN DE TRASPASO DE IIC TEST GLOBAL STOCK EUR",
  transferHtml("REEMB.POR TRASPASO I", "13/10/2025", "1.2000", "2,100.5000", "2,520.60", ["Comisiones", "Gastos"]),
  "2025-10-13T11:04:20Z"
);

export const transferIn = email(
  "EJECUCION DE UNA ORDEN DE TRASPASO DE IIC TEST GLOBAL STOCK EUR",
  transferHtml("SUSCR.POR TRASPASO I", "15/10/2025", "2.80", "900.2143", "2,520.60", [
    "Comisi&oacute;n Suscripci&oacute;n Gestora",
    "Comisi&oacute;n Suscripci&oacute;n Distribuidor",
  ]),
  "2025-10-15T00:05:42Z"
);

// ── Pension plan contribution ───────────────────────────────────────────────

function pensionHtml(shares: string, price: string, amount: string) {
  return inversisHtml(
    "APORTACION A PLANES DE PENSIONES",
    "0002",
    [
      sectionTitle("DETALLE APORTACI&Oacute;N"),
      fields(
        ["Tipo de operaci&oacute;n", "APORTACION A PLAN DE PENSIONES"],
        ["Referencia operaci&oacute;n", "100000003/1"],
        [
          "Descripci&oacute;n plan de pensiones",
          "MYINVESTOR INDEXADO GLOBAL PP<br>C&oacute;digo DGS: N5396<br>Sociedad Gestora: TEST GESTORA, S.A.<br>Entidad Depositaria:TEST DEPOSITARIA, S.A.",
        ]
      ),
      fields(
        ["Fecha de operaci&oacute;n", "06/03/2026"],
        ["Fecha valor", "05/03/2026"],
        ["Fecha liquidaci&oacute;n", "05/03/2026"]
      ),
      fields(
        ["N&uacute;mero de participaciones", shares],
        ["Precio bruto", eur(price)],
        ["Importe efectivo bruto", eur(amount)]
      ),
      fields(["Comisiones", eur("0.00")], ["Gastos", eur("0.00")], ["Tasas e impuestos", eur("0.00")]),
      fields(["Importe efectivo neto<sup> (1)</sup>", eur(amount)]),
    ].join("\r\n")
  );
}

export const pensionContribution = email(
  "** MYINVESTOR **APORTACION A PLANES DE PENSIONES : XXXXXX0002 # 06/03/2026 # APORTACION P.P. # MYINVESTOR INDEXADO GLOBAL PP # TIT: 28.250 # PRE: 21.24 # 600.00 EUR",
  pensionHtml("28.250", "21.239", "600.00")
);

/** Older subject layout without units and price. */
export const pensionContributionLegacySubject = email(
  "** MYINVESTOR **APORTACION A PLANES DE PENSIONES : XXXXXX0002 # 06/03/2026 # MYINVESTOR INDEXADO GLOBAL PP # 600.00 EUR",
  pensionHtml("28.250", "21.239", "600.00")
);

// ── Emails that must be skipped ─────────────────────────────────────────────

export const interestSettlement = email(
  "** MYINVESTOR **Comunicacion liquidacion cuenta corriente - Cta: XXXXXX0000#Fecha:  1/12/2026#LIQUIDAC. INTERESES #                0,75",
  inversisHtml("Comunicacion liquidacion cuenta corriente", "0000", fields(["Importe", eur("0.75")]))
);

export const sepaTransfer = email(
  "** MYINVESTOR **TRANSFERENCIA SEPA RECIBIDA : XXXXXX0000 # 01/12/2026 # 1000.00 EUR",
  inversisHtml("TRANSFERENCIA SEPA", "0000", "")
);

export const unknownEmail = email("Novedades de MyInvestor este mes", "<html><body>Hola</body></html>");

export const malformedOrder = email(
  "** MYINVESTOR **CONFIRMACIÓN DE OPERACIÓN DE VALORES : XXXXXX0001 # sin datos",
  inversisHtml("CONFIRMACI&Oacute;N DE OPERACI&Oacute;N DE VALORES", "0001", "")
);
