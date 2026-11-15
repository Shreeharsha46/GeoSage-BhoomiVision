import { describe, it, expect, vi } from 'vitest';
import { generateReportPDF } from '../utils/pdf';

describe('PDF generation', () => {
  it('exports a function', () => {
    expect(typeof generateReportPDF).toBe('function');
  });
});