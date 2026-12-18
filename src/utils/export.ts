import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ShopSettings, TransactionRecord } from '../types';
import { Balances, formatDateFr, formatDateTimeFr, formatNumberFr, PeriodReport } from './finance';

const TYPE_LABELS: Record<TransactionRecord['type'], string> = {
  sale: 'Vente',
  expense: 'Dépense',
  purchase: 'Achat marchandise',
  transfer: 'Transfert interne',
};

export function exportReportToExcel(
  settings: ShopSettings,
  report: PeriodReport,
  balances: Balances,
  transactions: TransactionRecord[]
) {
  const periodTxs = transactions
    .filter((tx) => tx.dateStr >= report.startDate && tx.dateStr <= report.endDate)
    .sort((a, b) => b.occurredAt - a.occurredAt);

  const summaryRows = [
    ['Rapport Financier', settings.shopName],
    ['Période', `${formatDateFr(report.startDate)} au ${formatDateFr(report.endDate)}`],
    ['Devise', settings.currency],
    [],
    ['Indicateur', `Montant (${settings.currency})`],
    ['Chiffre d’affaires (Ventes)', report.totalSales],
    ['Ventes en espèces', report.cashSales],
    ['Ventes numériques', report.digitalSales],
    [`Coût estimé des marchandises vendues (${100 - settings.estimatedMarginPercent}%)`, report.estimatedCogs],
    [`Marge brute estimée (${settings.estimatedMarginPercent}%)`, report.grossMargin],
    ['Dépenses / Charges d’exploitation', report.totalExpenses],
    ['Bénéfice net estimé', report.estimatedNetProfit],
    [],
    ['Achats de marchandises (Stock, hors charges)', report.totalPurchases],
    ['Transferts internes (Espèces ↔ Digital)', report.totalTransfers],
    [],
    ['Trésorerie actuelle — Solde Espèces', balances.cashBalance],
    ['Trésorerie actuelle — Solde Digital', balances.digitalBalance],
    ['Trésorerie totale', balances.totalBalance],
  ];

  const txRows = periodTxs.map((tx) => ({
    Date: tx.dateStr,
    Heure: new Date(tx.occurredAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    Type: TYPE_LABELS[tx.type],
    'Montant (FCFA)': tx.amount,
    'Mode de paiement': tx.paymentMethodName,
    Canal: tx.paymentChannel === 'cash' ? 'Espèces' : 'Digital',
    'Catégorie / Produit': tx.type === 'purchase' ? tx.productName : tx.categoryName || '-',
    Quantité: tx.type === 'purchase' ? tx.quantity : '',
    'Prix unitaire': tx.type === 'purchase' ? tx.unitPrice : '',
    Fournisseur: tx.supplier || '',
    Description: tx.description || tx.expression || '',
  }));

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 46 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Résumé');

  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length > 0
      ? txRows
      : [{ Date: '-', Heure: '-', Type: 'Aucune opération sur cette période', 'Montant (FCFA)': 0 }]
  );
  wsTx['!cols'] = [
    { wch: 12 },
    { wch: 8 },
    { wch: 18 },
    { wch: 16 },
    { wch: 22 },
    { wch: 10 },
    { wch: 22 },
    { wch: 10 },
    { wch: 14 },
    { wch: 18 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTx, 'Opérations');

  const filename = `Rapport_${settings.shopName.replace(/[^a-zA-Z0-9]/g, '_')}_${report.startDate}_${report.endDate}.xlsx`;
  XLSX.writeFile(wb, filename);
}

export function exportReportToPDF(
  settings: ShopSettings,
  report: PeriodReport,
  balances: Balances,
  transactions: TransactionRecord[]
) {
  const periodTxs = transactions
    .filter((tx) => tx.dateStr >= report.startDate && tx.dateStr <= report.endDate)
    .sort((a, b) => b.occurredAt - a.occurredAt);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const ccy = settings.currency;

  doc.setFillColor(0, 107, 104);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(settings.shopName, 14, 14);
  doc.setFontSize(10);
  doc.text(
    `Rapport financier · ${formatDateFr(report.startDate)} au ${formatDateFr(report.endDate)}`,
    14,
    22
  );

  doc.setTextColor(14, 43, 46);
  doc.setFontSize(12);
  doc.text('Synthèse financière & Trésorerie', 14, 40);

  autoTable(doc, {
    startY: 44,
    head: [['Indicateur', `Montant (${ccy})`]],
    body: [
      ['Chiffre d’affaires (Ventes)', formatNumberFr(report.totalSales)],
      ['  dont Ventes en espèces', formatNumberFr(report.cashSales)],
      ['  dont Ventes numériques', formatNumberFr(report.digitalSales)],
      [`Coût des marchandises vendues (${100 - settings.estimatedMarginPercent}%)`, formatNumberFr(report.estimatedCogs)],
      [`Marge brute estimée (${settings.estimatedMarginPercent}%)`, formatNumberFr(report.grossMargin)],
      ['Dépenses / Charges d’exploitation', formatNumberFr(report.totalExpenses)],
      ['Bénéfice net estimé', formatNumberFr(report.estimatedNetProfit)],
      ['Achats de marchandises (Stock)', formatNumberFr(report.totalPurchases)],
      ['Solde actuel Espèces', formatNumberFr(balances.cashBalance)],
      ['Solde actuel Digital', formatNumberFr(balances.digitalBalance)],
      ['Trésorerie totale actuelle', formatNumberFr(balances.totalBalance)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [0, 107, 104], textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 2.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 130;
  doc.setFontSize(12);
  doc.text(`Détail des opérations (${periodTxs.length})`, 14, nextY + 10);

  autoTable(doc, {
    startY: nextY + 14,
    head: [['Date / Heure', 'Type', 'Mode', 'Détails', `Montant (${ccy})`]],
    body:
      periodTxs.length > 0
        ? periodTxs.slice(0, 120).map((tx) => [
            formatDateTimeFr(tx.occurredAt),
            TYPE_LABELS[tx.type],
            tx.paymentMethodName,
            tx.type === 'purchase'
              ? `${tx.productName} (${tx.quantity} × ${formatNumberFr(tx.unitPrice)})`
              : tx.description || tx.categoryName || tx.expression || '-',
            formatNumberFr(tx.amount),
          ])
        : [['-', '-', '-', 'Aucune opération sur cette période', '0']],
    theme: 'striped',
    headStyles: { fillColor: [0, 107, 104], textColor: 255 },
    styles: { fontSize: 8.5, cellPadding: 2 },
    columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
  });

  const filename = `Rapport_${settings.shopName.replace(/[^a-zA-Z0-9]/g, '_')}_${report.startDate}_${report.endDate}.pdf`;
  doc.save(filename);
}
