import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ShopSettings, TransactionRecord } from '../types';
import {
  Balances,
  formatDateFr,
  formatDateTimeFr,
  formatNumberFr,
  formatQuantityFr,
  PeriodReport,
} from './finance';

const TYPE_LABELS: Record<TransactionRecord['type'], string> = {
  sale: 'Vente',
  expense: 'Dépense pro',
  purchase: 'Achat stock',
  transfer: 'Transfert interne',
  withdrawal: 'Retrait perso',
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
    ['Chiffre d’affaires (Ventes validées)', report.totalSales],
    ['  dont Espèces', report.cashSales],
    ['  dont Wave', report.waveSales],
    ['  dont Orange Money', report.orangeSales],
    ['  Remises accordées', report.totalDiscounts],
    ['Coût des marchandises vendues (CMV réel + estimé)', report.estimatedCogs],
    ['  dont CMV réel (ventes produits)', report.realCogs],
    [`  dont CMV estimé (${report.manualSalesCount} ventes manuelles)`, report.manualEstimatedCogs],
    ['Marge brute', report.grossMargin],
    ['Dépenses professionnelles', report.totalExpenses],
    ['Bénéfice net estimé', report.estimatedNetProfit],
    [],
    ['Retraits personnels (hors bénéfice)', report.totalWithdrawals],
    ['Achats de marchandises (Stock)', report.totalPurchases],
    ['Transferts internes (Espèces ↔ Digital)', report.totalTransfers],
    ['Ventes annulées (nombre)', report.cancelledCount],
    [],
    ['Trésorerie actuelle — Espèces', balances.cashBalance],
    ['Trésorerie actuelle — Wave', balances.waveBalance],
    ['Trésorerie actuelle — Orange Money', balances.orangeBalance],
    ['Trésorerie actuelle — Autre digital', balances.otherDigitalBalance],
    ['Trésorerie totale disponible', balances.totalBalance],
  ];

  const txRows = periodTxs.map((tx) => ({
    Date: tx.dateStr,
    Heure: new Date(tx.occurredAt).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    Statut: tx.status === 'cancelled' ? 'Annulée' : 'Validée',
    Type: TYPE_LABELS[tx.type],
    'Montant (FCFA)': tx.amount,
    Remise: tx.discount || 0,
    'Coût réel (CMV)': tx.hasRealCost ? tx.costTotal || 0 : '',
    'Mode de paiement': tx.paymentMethodName,
    Canal: tx.paymentChannel === 'cash' ? 'Espèces' : 'Digital',
    'Catégorie / Produit': tx.type === 'purchase' ? tx.productName : tx.categoryName || '-',
    Quantité: tx.type === 'purchase' ? tx.quantity : '',
    'Prix unitaire': tx.type === 'purchase' ? tx.unitPrice : '',
    Fournisseur: tx.supplier || '',
    Description:
      tx.status === 'cancelled' && tx.cancelReason
        ? `${tx.description || ''} [Annulée : ${tx.cancelReason}]`.trim()
        : tx.description || tx.expression || '',
  }));

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 48 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Résumé');

  if (report.topSellingProducts.length > 0) {
    const topRows = report.topSellingProducts.map((p, idx) => ({
      Rang: idx + 1,
      Produit: p.name,
      Unité: p.unit,
      'Quantité vendue': p.quantitySold,
      'Chiffre d’affaires': p.revenue,
      'Coût d’achat': p.cost,
      Bénéfice: p.profit,
    }));
    const wsTop = XLSX.utils.json_to_sheet(topRows);
    wsTop['!cols'] = [
      { wch: 6 },
      { wch: 26 },
      { wch: 10 },
      { wch: 16 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsTop, 'Top Produits');
  }

  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length > 0
      ? txRows
      : [{ Date: '-', Heure: '-', Statut: '-', Type: 'Aucune opération sur cette période', 'Montant (FCFA)': 0 }]
  );
  wsTx['!cols'] = [
    { wch: 12 },
    { wch: 8 },
    { wch: 10 },
    { wch: 16 },
    { wch: 15 },
    { wch: 10 },
    { wch: 15 },
    { wch: 20 },
    { wch: 10 },
    { wch: 22 },
    { wch: 10 },
    { wch: 12 },
    { wch: 18 },
    { wch: 32 },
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
      ['Chiffre d’affaires (Ventes validées)', formatNumberFr(report.totalSales)],
      ['  dont Espèces / Wave / Orange', `${formatNumberFr(report.cashSales)} / ${formatNumberFr(report.waveSales)} / ${formatNumberFr(report.orangeSales)}`],
      ['Coût des marchandises vendues (CMV)', formatNumberFr(report.estimatedCogs)],
      ['Marge brute', formatNumberFr(report.grossMargin)],
      ['Dépenses professionnelles', formatNumberFr(report.totalExpenses)],
      ['Bénéfice net estimé', formatNumberFr(report.estimatedNetProfit)],
      ['Retraits personnels (hors bénéfice)', formatNumberFr(report.totalWithdrawals)],
      ['Achats de marchandises (Stock)', formatNumberFr(report.totalPurchases)],
      ['Trésorerie — Espèces', formatNumberFr(balances.cashBalance)],
      ['Trésorerie — Wave', formatNumberFr(balances.waveBalance)],
      ['Trésorerie — Orange Money', formatNumberFr(balances.orangeBalance)],
      ['Trésorerie totale disponible', formatNumberFr(balances.totalBalance)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [0, 107, 104], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 2.2 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  let nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 128;

  if (report.topSellingProducts.length > 0) {
    doc.setFontSize(11);
    doc.text('Top produits vendus', 14, nextY + 9);
    autoTable(doc, {
      startY: nextY + 12,
      head: [['Produit', 'Qté', `CA (${ccy})`, `Bénéfice (${ccy})`]],
      body: report.topSellingProducts.map((p) => [
        p.name,
        `${formatQuantityFr(p.quantitySold)} ${p.unit}`,
        formatNumberFr(p.revenue),
        formatNumberFr(p.profit),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [0, 107, 104], textColor: 255 },
      styles: { fontSize: 8.5, cellPadding: 2 },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold' },
      },
    });
    nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 40;
  }

  doc.setFontSize(11);
  doc.text(`Détail des opérations (${periodTxs.length})`, 14, nextY + 9);

  autoTable(doc, {
    startY: nextY + 12,
    head: [['Date / Heure', 'Type', 'Mode', 'Détails', `Montant (${ccy})`]],
    body:
      periodTxs.length > 0
        ? periodTxs.slice(0, 120).map((tx) => [
            formatDateTimeFr(tx.occurredAt),
            tx.status === 'cancelled' ? `${TYPE_LABELS[tx.type]} (Annulée)` : TYPE_LABELS[tx.type],
            tx.paymentMethodName,
            tx.type === 'purchase'
              ? `${tx.productName} (${formatQuantityFr(tx.quantity)} × ${formatNumberFr(tx.unitPrice)})`
              : tx.description || tx.categoryName || tx.expression || '-',
            formatNumberFr(tx.amount),
          ])
        : [['-', '-', '-', 'Aucune opération sur cette période', '0']],
    theme: 'striped',
    headStyles: { fillColor: [0, 107, 104], textColor: 255 },
    styles: { fontSize: 8, cellPadding: 1.8 },
    columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
  });

  const filename = `Rapport_${settings.shopName.replace(/[^a-zA-Z0-9]/g, '_')}_${report.startDate}_${report.endDate}.pdf`;
  doc.save(filename);
}
