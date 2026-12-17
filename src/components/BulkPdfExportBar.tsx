import React, { useState } from 'react';
import { CalendarClock, Download, FileSpreadsheet, Layers } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { GymExportData } from '../types/platform.ts';
import {
  exportCompleteGymDataPdf,
  exportTodaysSubscriptionDuesPdf,
  exportTotalRunningRecordsPdf,
} from '../utils/pdfExport.ts';

export function BulkPdfExportBar({
  gymId,
  gymName,
  onToast,
}: {
  gymId?: number | null;
  gymName?: string;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [busyMode, setBusyMode] = useState<'running' | 'today' | 'all' | null>(null);

  const handleDownload = async (mode: 'running' | 'today' | 'all') => {
    setBusyMode(mode);
    try {
      const q = gymId ? `?gymId=${gymId}` : '';
      const data = await apiFetch<GymExportData>(`/api/gym/reports/export-data${q}`);
      if (mode === 'running') {
        exportTotalRunningRecordsPdf(data);
        onToast('success', `Downloaded Total Running Records PDF (${data.allMembers.length} members).`);
      } else if (mode === 'today') {
        exportTodaysSubscriptionDuesPdf(data);
        onToast('success', `Downloaded Today's Subscription Payments PDF.`);
      } else {
        exportCompleteGymDataPdf(data);
        onToast('success', `Downloaded Complete All-Data PDF for ${data.gym.name}.`);
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to generate PDF.');
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-[#15151C] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-bold text-white">
          Bulk PDF Downloads {gymName ? `· ${gymName}` : ''}
        </p>
        <p className="text-xs text-[#A1A1AA]">
          Download all running admission records, people paying for subscriptions today, or the complete gym ledger at once.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busyMode !== null}
          onClick={() => handleDownload('running')}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#B7FF3C]" />
          {busyMode === 'running' ? 'Generating...' : 'Total Running Records PDF'}
        </button>
        <button
          type="button"
          disabled={busyMode !== null}
          onClick={() => handleDownload('today')}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
        >
          <CalendarClock className="w-4 h-4 text-[#B7FF3C]" />
          {busyMode === 'today' ? 'Generating...' : "Today's Subscription Due PDF"}
        </button>
        <button
          type="button"
          disabled={busyMode !== null}
          onClick={() => handleDownload('all')}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
        >
          <Layers className="w-4 h-4" />
          <Download className="w-3.5 h-3.5" />
          {busyMode === 'all' ? 'Generating...' : 'All Gym Data PDF'}
        </button>
      </div>
    </div>
  );
}
