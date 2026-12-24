'use client';

import React, { useRef } from 'react';
import { X, FileDown, Printer, ExternalLink, FileText } from 'lucide-react';
import type { PdfPreviewResult } from '@/lib/exports';

interface PdfPreviewModalProps {
  preview: PdfPreviewResult | null;
  title?: string;
  onClose: () => void;
  onDownloaded?: () => void;
}

export default function PdfPreviewModal({
  preview,
  title,
  onClose,
  onDownloaded,
}: PdfPreviewModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  if (!preview) return null;

  const handlePrint = () => {
    try {
      iframeRef.current?.contentWindow?.focus();
      iframeRef.current?.contentWindow?.print();
    } catch {
      preview.download();
    }
  };

  const handleDownload = () => {
    preview.download();
    onDownloaded?.();
  };

  return (
    <div
      className="no-print fixed inset-0 z-[70] bg-slate-900/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Dokumen PDF"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-[#0F1E3D] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#5EEAD4] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                {title || 'Pratinjau Dokumen PDF'}
              </h2>
              <p className="text-[11px] text-slate-300 font-mono truncate">{preview.fileName}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={preview.blobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Buka Tab Baru</span>
            </a>
            <button
              type="button"
              onClick={handlePrint}
              className="h-9 px-3 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="h-9 px-3.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau PDF"
              className="h-9 w-9 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Embedded PDF Viewer */}
        <div className="flex-1 bg-slate-200/80 relative overflow-hidden">
          <iframe
            ref={iframeRef}
            src={preview.blobUrl}
            title="Pratinjau Dokumen PDF"
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
}
