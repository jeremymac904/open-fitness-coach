import type { PrintableLog } from '@ofc/core';

const MARGIN = 36;
const HEADER_HEIGHT = 18;
const ROW_HEIGHT = 26;

/**
 * Renders the printable log as a real PDF file, in the same letter-landscape
 * layout as templates/printable-workout-log.html. Works offline.
 */
export async function renderPrintablePdf(log: PrintableLog): Promise<Blob> {
  // Loaded on demand so the logger stays fast; the chunk is still precached for offline use.
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const usable = pageWidth - MARGIN * 2;

  const setColumns = Math.max(4, ...log.rows.map((row) => row.sets.length));
  const setCell = 34;
  const exerciseWidth = 120;
  const targetWidth = 90;
  const notesWidth = usable - exerciseWidth - targetWidth - setColumns * setCell * 3;

  let y = MARGIN;
  doc.setFontSize(15);
  doc.text(log.title, MARGIN, y + 12);
  y += 24;

  doc.setFontSize(9);
  const meta = [
    `Date: ${log.meta.date || '________'}`,
    `Session: ${log.meta.session || '________'}`,
    `Bodyweight (lb/kg): ${log.meta.bodyweight || '________'}`,
    `Sleep (h): ${log.meta.sleep || '____'}`,
    `Energy 1-10: ${log.meta.energy || '____'}`,
  ].join('    ');
  doc.text(meta, MARGIN, y + 10);
  y += 18;

  doc.setFontSize(8);
  doc.text(doc.splitTextToSize(log.legend, usable), MARGIN, y + 8);
  y += 20;

  const drawCell = (
    x: number,
    top: number,
    width: number,
    height: number,
    text: string,
    bold = false,
  ) => {
    doc.setDrawColor(120);
    doc.rect(x, top, width, height);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(8);
    const lines = doc.splitTextToSize(text || '', width - 6).slice(0, 2);
    doc.text(lines, x + 3, top + 11);
  };

  let x = MARGIN;
  drawCell(x, y, exerciseWidth, HEADER_HEIGHT * 2, 'Exercise', true);
  x += exerciseWidth;
  drawCell(x, y, targetWidth, HEADER_HEIGHT * 2, 'Target (sets x reps @ RIR)', true);
  x += targetWidth;
  for (let index = 0; index < setColumns; index += 1) {
    drawCell(x, y, setCell * 3, HEADER_HEIGHT, `Set ${index + 1}`, true);
    drawCell(x, y + HEADER_HEIGHT, setCell, HEADER_HEIGHT, 'Load', true);
    drawCell(x + setCell, y + HEADER_HEIGHT, setCell, HEADER_HEIGHT, 'Reps', true);
    drawCell(x + setCell * 2, y + HEADER_HEIGHT, setCell, HEADER_HEIGHT, 'RIR', true);
    x += setCell * 3;
  }
  drawCell(x, y, notesWidth, HEADER_HEIGHT * 2, 'Pain 0-10 / notes', true);
  y += HEADER_HEIGHT * 2;

  for (const row of log.rows) {
    if (y + ROW_HEIGHT > pageHeight - MARGIN - 24) {
      doc.addPage();
      y = MARGIN;
    }
    let cellX = MARGIN;
    drawCell(cellX, y, exerciseWidth, ROW_HEIGHT, row.exercise);
    cellX += exerciseWidth;
    drawCell(cellX, y, targetWidth, ROW_HEIGHT, row.target);
    cellX += targetWidth;
    for (let index = 0; index < setColumns; index += 1) {
      const set = row.sets[index] ?? { load: '', reps: '', rir: '' };
      drawCell(cellX, y, setCell, ROW_HEIGHT, set.load);
      drawCell(cellX + setCell, y, setCell, ROW_HEIGHT, set.reps);
      drawCell(cellX + setCell * 2, y, setCell, ROW_HEIGHT, set.rir);
      cellX += setCell * 3;
    }
    drawCell(cellX, y, notesWidth, ROW_HEIGHT, row.notes);
    y += ROW_HEIGHT;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(doc.splitTextToSize(log.footer, usable), MARGIN, pageHeight - MARGIN);

  return doc.output('blob');
}
