import { jsPDF } from 'jspdf';
import type { Payment, PropertySettings } from '../types';
import { amountToIndianWords, formatPdfINR } from './currency';
import { formatDisplayDate, formatIstDateTime, formatRentPeriod } from './dateUtils';
import { buildWhatsAppChatUrl } from './phone';

export interface ReceiptPdfResult {
  blob: Blob;
  file: File;
  fileName: string;
}

function sanitizeFileSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'Receipt';
}

export function getReceiptFileName(payment: Payment): string {
  const receiptSeg = sanitizeFileSegment(payment.receiptNumber);
  const flatSeg = sanitizeFileSegment(`Flat-${payment.flatNumberSnapshot}`);
  const periodSeg = sanitizeFileSegment(`${payment.rentYear}-${String(payment.rentMonth).padStart(2, '0')}`);
  return `${receiptSeg}_${flatSeg}_${periodSeg}.pdf`;
}

/**
 * Generates an A4 professional residential rent receipt PDF strictly from stored payment snapshots.
 * Never uploads PDFs to Firebase Storage — generated completely in the browser.
 */
export function generateReceiptPdf(
  payment: Payment,
  settings: PropertySettings
): ReceiptPdfResult {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  const forest: [number, number, number] = [27, 67, 50];
  const forestLight: [number, number, number] = [235, 243, 238];
  const forestAccent: [number, number, number] = [45, 106, 79];
  const ink: [number, number, number] = [23, 33, 28];
  const muted: [number, number, number] = [92, 104, 97];
  const border: [number, number, number] = [208, 216, 211];
  const danger: [number, number, number] = [155, 44, 44];

  // Outer receipt card border (upper residential receipt area + clean notes/footer)
  const cardTop = 18;
  const cardHeight = 236;

  doc.setDrawColor(...forest);
  doc.setLineWidth(0.7);
  doc.rect(margin, cardTop, contentWidth, cardHeight);

  doc.setDrawColor(...border);
  doc.setLineWidth(0.25);
  doc.rect(margin + 1.8, cardTop + 1.8, contentWidth - 3.6, cardHeight - 3.6);

  // Header band
  const headerHeight = 36;
  doc.setFillColor(...forest);
  doc.rect(margin + 1.8, cardTop + 1.8, contentWidth - 3.6, headerHeight, 'F');

  const propertyTitle = (settings.propertyName || 'CHENNAKESHAVA NILAYA').toUpperCase();
  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text(propertyTitle, pageWidth / 2, cardTop + 16, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(216, 232, 223);
  if (settings.address && settings.address.trim()) {
    doc.text(settings.address.trim(), pageWidth / 2, cardTop + 22.5, { align: 'center', maxWidth: contentWidth - 24 });
    doc.setDrawColor(135, 178, 155);
    doc.setLineWidth(0.25);
    doc.line(margin + 46, cardTop + 26.5, pageWidth - margin - 46, cardTop + 26.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text('RENT PAYMENT RECEIPT', pageWidth / 2, cardTop + 32.5, { align: 'center' });
  } else {
    doc.setDrawColor(135, 178, 155);
    doc.setLineWidth(0.25);
    doc.line(margin + 46, cardTop + 21.5, pageWidth - margin - 46, cardTop + 21.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text('RENT PAYMENT RECEIPT', pageWidth / 2, cardTop + 29, { align: 'center' });
  }

  let y = cardTop + headerHeight + 12;

  // Receipt Meta Strip
  doc.setFillColor(...forestLight);
  doc.setDrawColor(...border);
  doc.setLineWidth(0.25);
  doc.roundedRect(margin + 8, y, contentWidth - 16, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text('RECEIPT NUMBER', margin + 13, y + 6.5);
  doc.text('RECEIPT / PAYMENT DATE', pageWidth / 2 + 2, y + 6.5, { align: 'center' });
  doc.text('STATUS', pageWidth - margin - 13, y + 6.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...forest);
  doc.text(payment.receiptNumber, margin + 13, y + 13.5);

  doc.setTextColor(...ink);
  doc.text(formatDisplayDate(payment.paymentDate), pageWidth / 2 + 2, y + 13.5, { align: 'center' });

  if (payment.status === 'cancelled') {
    doc.setTextColor(...danger);
    doc.text('CANCELLED', pageWidth - margin - 13, y + 13.5, { align: 'right' });
  } else {
    doc.setTextColor(...forestAccent);
    const typeLabel =
      payment.paymentType === 'partial'
        ? 'PARTIAL PAYMENT'
        : payment.paymentType === 'additional'
          ? 'ADDITIONAL PAYMENT'
          : 'PAID';
    doc.text(typeLabel, pageWidth - margin - 13, y + 13.5, { align: 'right' });
  }

  y += 28;

  // Detail Rows
  const tableX = margin + 8;
  const tableW = contentWidth - 16;
  const labelW = 60;

  const rows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Tenant Name', value: payment.tenantNameSnapshot, bold: true },
    { label: 'Flat Number', value: `Flat ${payment.flatNumberSnapshot}`, bold: true },
    { label: 'Rent Period', value: formatRentPeriod(payment.rentMonth, payment.rentYear) },
    { label: 'Monthly Rent', value: formatPdfINR(payment.monthlyRentSnapshot) },
    { label: 'Amount Received', value: formatPdfINR(payment.amountReceived), bold: true },
    { label: 'Payment Mode', value: payment.paymentMode },
    {
      label: 'Transaction Reference',
      value: payment.transactionReference?.trim() ? payment.transactionReference.trim() : 'N/A',
    },
  ];

  const rowH = 12;
  rows.forEach((row, index) => {
    if (index % 2 === 0) {
      doc.setFillColor(250, 251, 250);
      doc.rect(tableX, y, tableW, rowH, 'F');
    }
    doc.setDrawColor(...border);
    doc.setLineWidth(0.2);
    doc.rect(tableX, y, tableW, rowH, 'S');
    doc.line(tableX + labelW, y, tableX + labelW, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...muted);
    doc.text(row.label, tableX + 4, y + 7.6);

    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    doc.setFontSize(row.bold ? 10.5 : 10);
    doc.setTextColor(...ink);
    doc.text(row.value, tableX + labelW + 5, y + 7.6, { maxWidth: tableW - labelW - 9 });
    y += rowH;
  });

  y += 9;

  // Highlighted Amount in Words box
  const wordsText = amountToIndianWords(payment.amountReceived);
  const splitWords = doc.splitTextToSize(wordsText, tableW - 10);
  const wordsBoxH = Math.max(20, 12 + splitWords.length * 5.2);

  doc.setFillColor(...forestLight);
  doc.setDrawColor(...forestAccent);
  doc.setLineWidth(0.35);
  doc.roundedRect(tableX, y, tableW, wordsBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...forest);
  doc.text('AMOUNT IN WORDS', tableX + 5, y + 6.5);

  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...ink);
  doc.text(splitWords, tableX + 5, y + 13.5);

  y += wordsBoxH + 10;

  // Optional notes / cancellation notice
  if (payment.status === 'cancelled') {
    const cancelText = `CANCELLED RECEIPT — Reason: ${payment.cancellationReason || 'Cancelled by owner'}${
      payment.cancelledAt ? ` (${formatIstDateTime(payment.cancelledAt)})` : ''
    }`;
    const splitCancel = doc.splitTextToSize(cancelText, tableW - 10);
    const cancelBoxH = Math.max(16, 8 + splitCancel.length * 4.8);
    doc.setFillColor(253, 236, 236);
    doc.setDrawColor(...danger);
    doc.setLineWidth(0.35);
    doc.roundedRect(tableX, y, tableW, cancelBoxH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...danger);
    doc.text(splitCancel, tableX + 5, y + 7.5);
    y += cancelBoxH + 8;
  } else if (payment.notes && payment.notes.trim()) {
    const splitNotes = doc.splitTextToSize(`Note: ${payment.notes.trim()}`, tableW - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...muted);
    doc.text(splitNotes, tableX + 2, y + 4);
    y += splitNotes.length * 4.6 + 6;
  }

  // Acknowledgment text
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...muted);
  const ack = `Received with thanks from ${payment.tenantNameSnapshot} the sum of ${formatPdfINR(payment.amountReceived)} towards monthly residential rent for Flat ${payment.flatNumberSnapshot}, ${settings.propertyName || 'Chennakeshava Nilaya'}, for the period of ${formatRentPeriod(payment.rentMonth, payment.rentYear)}.`;
  const splitAck = doc.splitTextToSize(ack, tableW);
  doc.text(splitAck, tableX, Math.max(y + 4, cardTop + cardHeight - 66));

  // Signature block pinned neatly near bottom of card
  const sigBaseY = cardTop + cardHeight - 24;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text(`Issued on: ${formatIstDateTime(payment.createdAt)} (IST)`, tableX, sigBaseY - 2);
  doc.text('System-verified permanent record', tableX, sigBaseY + 3.5);

  const sigLineStart = pageWidth - margin - 72;
  const sigLineEnd = pageWidth - margin - 8;
  doc.setDrawColor(...forest);
  doc.setLineWidth(0.35);
  doc.line(sigLineStart, sigBaseY - 4, sigLineEnd, sigBaseY - 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...ink);
  doc.text(settings.authorisedSignatory || 'Authorised Signatory', (sigLineStart + sigLineEnd) / 2, sigBaseY + 2, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text(`For ${settings.propertyName || 'Chennakeshava Nilaya'}`, (sigLineStart + sigLineEnd) / 2, sigBaseY + 6.5, {
    align: 'center',
  });

  // Watermark if cancelled
  if (payment.status === 'cancelled') {
    doc.saveGraphicsState();
    const gStateCtor = (doc as unknown as { GState?: new (opts: { opacity: number }) => unknown }).GState;
    if (gStateCtor) {
      (doc as unknown as { setGState: (state: unknown) => void }).setGState(new gStateCtor({ opacity: 0.13 }));
    }
    doc.setTextColor(180, 48, 48);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(54);
    doc.text('CANCELLED', pageWidth / 2, cardTop + cardHeight / 2 + 12, {
      align: 'center',
      angle: 32,
    });
    doc.restoreGraphicsState();
  }

  // Subtle footer below card
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(130, 140, 134);
  doc.text(
    `${settings.propertyName || 'Chennakeshava Nilaya'} · Rent Receipt Manager · Historical receipt generated from immutable snapshot`,
    pageWidth / 2,
    cardTop + cardHeight + 9,
    { align: 'center' }
  );

  const fileName = getReceiptFileName(payment);
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });
  return { blob, file, fileName };
}

export function downloadReceiptPdf(payment: Payment, settings: PropertySettings): string {
  const { blob, fileName } = generateReceiptPdf(payment, settings);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return fileName;
}

export function buildReceiptShareMessage(payment: Payment, settings: PropertySettings): string {
  const statusSuffix = payment.status === 'cancelled' ? ' [CANCELLED]' : '';
  return [
    `*${settings.propertyName || 'Chennakeshava Nilaya'} – Rent Payment Receipt*${statusSuffix}`,
    `Receipt No: ${payment.receiptNumber}`,
    `Tenant: ${payment.tenantNameSnapshot}`,
    `Flat: ${payment.flatNumberSnapshot}`,
    `Rent Period: ${formatRentPeriod(payment.rentMonth, payment.rentYear)}`,
    `Amount Received: ${formatPdfINR(payment.amountReceived, false)}`,
    `Payment Date: ${formatDisplayDate(payment.paymentDate)}`,
    `Mode: ${payment.paymentMode}`,
    payment.transactionReference ? `Ref: ${payment.transactionReference}` : '',
    '',
    'Thank you for your payment.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function canNativeShareFile(file: File): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

/**
 * Attempts native Web Share API with the actual PDF file attached (supported on Android Chrome, iOS Safari).
 * Returns 'shared', 'cancelled', or 'unsupported'.
 */
export async function shareReceiptPdfNative(
  payment: Payment,
  settings: PropertySettings
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const { file } = generateReceiptPdf(payment, settings);
  if (!canNativeShareFile(file)) {
    return 'unsupported';
  }
  try {
    await navigator.share({
      title: `Rent Receipt ${payment.receiptNumber} – Flat ${payment.flatNumberSnapshot}`,
      text: buildReceiptShareMessage(payment, settings),
      files: [file],
    });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

export type WhatsAppShareResult =
  | { status: 'share-sheet-opened' }
  | { status: 'fallback-chat-opened'; fileName: string; openedDirectChat: boolean }
  | { status: 'cancelled' };

/**
 * Opens native Web Share API with the actual PDF file when supported.
 * Otherwise downloads the PDF and opens the tenant's WhatsApp chat with a pre-filled message.
 * Note: Never reports "sent" automatically — the user must complete sending inside WhatsApp.
 */
export async function shareReceiptViaWhatsApp(
  payment: Payment,
  settings: PropertySettings,
  targetWhatsAppNumber?: string
): Promise<WhatsAppShareResult> {
  const message = buildReceiptShareMessage(payment, settings);
  const { file } = generateReceiptPdf(payment, settings);
  if (canNativeShareFile(file)) {
    try {
      await navigator.share({
        title: `Rent Receipt ${payment.receiptNumber}`,
        text: message,
        files: [file],
      });
      return { status: 'share-sheet-opened' };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { status: 'cancelled' };
      }
    }
  }

  // Fallback: download PDF + open tenant's specific WhatsApp chat with pre-filled summary
  const fileName = downloadReceiptPdf(payment, settings);
  const resolvedPhone = targetWhatsAppNumber || payment.whatsappNumberSnapshot || '';
  const chatUrl = buildWhatsAppChatUrl(
    resolvedPhone,
    `${message}\n\n(Please attach the downloaded PDF: ${fileName})`
  );
  window.open(chatUrl, '_blank', 'noopener,noreferrer');
  return {
    status: 'fallback-chat-opened',
    fileName,
    openedDirectChat: Boolean(resolvedPhone),
  };
}
