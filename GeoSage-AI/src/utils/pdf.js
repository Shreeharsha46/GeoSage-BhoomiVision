import { jsPDF } from 'jspdf';
import { getAnalysisImages } from './storage';

/**
 * Generate a PDF report for a given analysis and parcel.
 * Returns a Blob (application/pdf).
 */
export async function generateReportPDF(analysisMeta, parcel) {
  // fetch images from IndexedDB
  const { old_image, new_image, heatmap_image, highlighted_image } = await getAnalysisImages(analysisMeta.id);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = margin;

  // Helper to add a new page if needed
  const checkSpace = (needed) => {
    if (y + needed > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Title
  doc.setFontSize(22);
  doc.setTextColor(0x1a, 0x3a, 0x2e); // dark green
  doc.text('GeoSage AI – Land Verification Report', pageWidth / 2, y, { align: 'center' });
  y += 30;

  // Report meta
  doc.setFontSize(10);
  doc.setTextColor(80);
  const reportId = `RPT-${Date.now().toString(36).toUpperCase()}`;
  doc.text(`Report ID: ${reportId}`, margin, y);
  y += 14;
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
  y += 14;
  doc.text(`Parcel ID: ${parcel?.id || '—'}`, margin, y);
  y += 14;
  doc.text(`Location: ${parcel?.location || '—'}`, margin, y);
  y += 14;
  doc.text(`Analysis ID: ${analysisMeta?.id || '—'}`, margin, y);
  y += 14;
  doc.text(`Analysis Date: ${analysisMeta?.timestamp ? new Date(analysisMeta.timestamp).toLocaleString() : '—'}`, margin, y);
  y += 24;

  // Disclaimer
  doc.setFontSize(9);
  doc.setTextColor(150);
  const disclaimer = 'This report presents pixel‑level image differences only. It does not constitute legal verification of land ownership, boundaries, or encroachment. All figures are derived from automated image processing and should be validated by a qualified surveyor.';
  const splitDisc = doc.splitTextToSize(disclaimer, pageWidth - 2 * margin);
  doc.text(splitDisc, margin, y);
  y += splitDisc.length * 12 + 12;

  // Section: Methodology
  doc.setFontSize(12);
  doc.setTextColor(0);
  doc.text('Methodology', margin, y);
  y += 18;
  doc.setFontSize(10);
  const method = analysisMeta?.alignment_note || 'Images compared as‑provided (no alignment performed).';
  const methodLines = doc.splitTextToSize(`Change detection performed using OpenCV pixel difference. ${method} A Gaussian blur (5x5) was applied before absolute differencing. Threshold 30 (binary) produced a change mask. Contours ≥100 px were counted as regions. A heatmap (COLORMAP_JET) visualises intensity of difference.`, pageWidth - 2 * margin);
  doc.text(methodLines, margin, y);
  y += methodLines.length * 12 + 12;

  // Section: Quantitative Results
  doc.setFontSize(12);
  doc.setTextColor(0);
  doc.text('Quantitative Results', margin, y);
  y += 18;
  doc.setFontSize(10);
  const results = [
    ['Metric', 'Value'],
    ['Changed Pixels', analysisMeta?.changed_pixels?.toLocaleString() || '—'],
    ['Total Pixels', analysisMeta?.total_pixels?.toLocaleString() || '—'],
    ['Change Percentage', analysisMeta?.change_percentage?.toFixed(2) + '%' || '—'],
    ['Detected Regions', analysisMeta?.detected_regions?.toString() || '—'],
  ];
  // simple table
  const colWidth = (pageWidth - 2 * margin) / 2;
  results.forEach((row, i) => {
    checkSpace(18);
    doc.setFontStyle(i === 0 ? 'bold' : 'normal');
    doc.text(row[0], margin, y);
    doc.text(row[1], margin + colWidth, y);
    y += 16;
  });
  y += 10;

  // Section: Images
  const addImageSection = (label, base64, maxW = pageWidth - 2 * margin) => {
    if (!base64) return;
    checkSpace(18);
    doc.setFontSize(11);
    doc.setFontStyle('bold');
    doc.text(label, margin, y);
    y += 16;
    try {
      const imgProps = doc.getImageProperties(`data:image/png;base64,${base64}`);
      const ratio = imgProps.height / imgProps.width;
      const w = Math.min(maxW, imgProps.width);
      const h = w * ratio;
      checkSpace(h + 10);
      doc.addImage(`data:image/png;base64,${base64}`, 'PNG', margin, y, w, h);
      y += h + 12;
    } catch (e) {
      doc.setFontSize(9);
      doc.setTextColor(200,0,0);
      doc.text('Unable to embed image.', margin, y);
      y += 12;
    }
  };

  // Old & New side by side? We'll place sequentially.
  addImageSection('Before (Old Satellite Image)', old_image);
  addImageSection('After (Recent Satellite Image)', new_image);
  addImageSection('Heatmap (Change Intensity)', heatmap_image);
  addImageSection('Highlighted Changes (Red Boxes)', highlighted_image);

  // Section: Boundary Comparison (if any)
  // We could attach comparisonResult to analysis; for now skip.

  // Footer with page numbers
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
    doc.text('GeoSage AI – Preliminary Report', margin, doc.internal.pageSize.getHeight() - 20);
  }

  return doc.output('blob');
}