'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Search,
  Microscope,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  AlertCircle,
  MessageCircle,
  Loader2,
  RefreshCw,
  Globe,
  Sparkles,
  Newspaper,
} from 'lucide-react';
import type { VerificationMode, VerificationResult, VerificationVerdict } from '@/types';

interface VerifyReferenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  threadId: string;
  threadTitle: string;
  threadCategory?: string;
  sourceUrl?: string | null;
}

const VERDICT_STYLES: Record<
  VerificationVerdict,
  {
    bg: string;
    border: string;
    text: string;
    Icon: React.ComponentType<{ size?: number; className?: string }>;
  }
> = {
  corroborated: {
    bg: 'bg-emerald-50 dark:bg-emerald-500/10',
    border: 'border-emerald-200 dark:border-emerald-500/30',
    text: 'text-emerald-700 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  partially_verified: {
    bg: 'bg-amber-50 dark:bg-yellow-500/10',
    border: 'border-amber-200 dark:border-yellow-500/30',
    text: 'text-amber-800 dark:text-yellow-300',
    Icon: HelpCircle,
  },
  unverified: {
    bg: 'bg-zinc-100 dark:bg-zinc-800/70',
    border: 'border-zinc-300 dark:border-zinc-700',
    text: 'text-zinc-700 dark:text-zinc-300',
    Icon: AlertCircle,
  },
  disputed: {
    bg: 'bg-red-50 dark:bg-red-500/10',
    border: 'border-red-200 dark:border-red-500/30',
    text: 'text-red-700 dark:text-red-300',
    Icon: AlertTriangle,
  },
  opinion_or_discussion: {
    bg: 'bg-sky-50 dark:bg-sky-500/10',
    border: 'border-sky-200 dark:border-sky-500/30',
    text: 'text-sky-700 dark:text-sky-300',
    Icon: MessageCircle,
  },
};

const CONFIDENCE_LABELS: Record<'high' | 'medium' | 'low', string> = {
  high: 'ความมั่นใจสูง',
  medium: 'ความมั่นใจปานกลาง',
  low: 'ความมั่นใจต่ำ',
};

const PROVIDER_BADGE: Record<
  'google_ai' | 'serpapi_news' | 'serpapi_web',
  { label: string; className: string }
> = {
  google_ai: {
    label: 'Google AI Search',
    className:
      'bg-amber-50 dark:bg-yellow-500/10 text-amber-700 dark:text-yellow-300 border-amber-200 dark:border-yellow-500/25',
  },
  serpapi_news: {
    label: 'SerpApi News',
    className:
      'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/25',
  },
  serpapi_web: {
    label: 'SerpApi Web',
    className:
      'bg-purple-50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/25',
  },
};

export default function VerifyReferenceModal({
  isOpen,
  onClose,
  threadId,
  threadTitle,
  threadCategory,
  sourceUrl,
}: VerifyReferenceModalProps) {
  const [selectedMode, setSelectedMode] = useState<VerificationMode | null>(null);
  const [resultsByMode, setResultsByMode] = useState<
    Partial<Record<VerificationMode, VerificationResult>>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMode, setLoadingMode] = useState<VerificationMode | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const runVerification = async (mode: VerificationMode, force = false) => {
    setSelectedMode(mode);
    setErrorMsg('');

    if (!force && resultsByMode[mode]) {
      return;
    }

    setIsLoading(true);
    setLoadingMode(mode);

    try {
      const res = await fetch(`/api/threads/${threadId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, force }),
      });

      const data = await res.json();
      if (!res.ok || !data.verification) {
        setErrorMsg(data.error || 'ไม่สามารถตรวจสอบข้อมูลอ้างอิงได้ในขณะนี้');
        return;
      }

      setResultsByMode((prev) => ({
        ...prev,
        [mode]: data.verification as VerificationResult,
      }));
    } catch {
      setErrorMsg('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsLoading(false);
      setLoadingMode(null);
    }
  };

  const activeResult = selectedMode ? resultsByMode[selectedMode] : undefined;
  const verdictStyle = activeResult ? VERDICT_STYLES[activeResult.verdict] : null;
  const VerdictIcon = verdictStyle?.Icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#101217] border border-zinc-200 dark:border-white/[0.1] rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-zinc-800 dark:text-zinc-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08] shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <span>ตรวจสอบข้อมูลและแหล่งข่าวอ้างอิง</span>
                {threadCategory && (
                  <span className="text-[10px] font-mono font-normal px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400">
                    z/{threadCategory}
                  </span>
                )}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5 leading-snug">
                {threadTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X size={16} />
          </button>
        </div>

        {/* Mode Selector: "ตรวจสอบ" & "ตรวจสอบเชิงลึก" */}
        <div className="px-4 sm:px-6 py-3.5 bg-zinc-50/80 dark:bg-white/[0.02] border-b border-zinc-200 dark:border-white/[0.06] shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => runVerification('standard')}
              className={`group flex items-start gap-3 p-3 rounded-xl border text-left transition-all disabled:opacity-60 ${
                selectedMode === 'standard'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 dark:border-emerald-500/50 shadow-sm'
                  : 'bg-white dark:bg-[#14171f] border-zinc-200 dark:border-white/[0.08] hover:border-emerald-400/60 dark:hover:border-emerald-500/40'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                  selectedMode === 'standard'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {isLoading && loadingMode === 'standard' ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Search size={15} />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    ตรวจสอบ
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                    Google AI
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                  ค้นหาข่าวที่คล้ายกันและเปรียบเทียบอ้างอิงอย่างรวดเร็วด้วย Google AI + Search
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => runVerification('deep')}
              className={`group flex items-start gap-3 p-3 rounded-xl border text-left transition-all disabled:opacity-60 ${
                selectedMode === 'deep'
                  ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-400 dark:border-sky-500/50 shadow-sm'
                  : 'bg-white dark:bg-[#14171f] border-zinc-200 dark:border-white/[0.08] hover:border-sky-400/60 dark:hover:border-sky-500/40'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                  selectedMode === 'deep'
                    ? 'bg-sky-600 text-white'
                    : 'bg-sky-100 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400'
                }`}
              >
                {isLoading && loadingMode === 'deep' ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Microscope size={15} />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    ตรวจสอบเชิงลึก
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300">
                    AI + SerpApi
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                  ดึงข่าวจากหลายสำนักด้วย SerpApi ผสาน AI วิเคราะห์เทียบข้อเท็จจริงแบบเจาะลึก
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {sourceUrl && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-100 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.06] text-xs">
              <div className="flex items-center gap-1.5 min-w-0 text-zinc-600 dark:text-zinc-400">
                <Globe size={13} className="text-amber-600 dark:text-yellow-400 shrink-0" />
                <span className="shrink-0 font-semibold">แหล่งอ้างอิงในโพสต์:</span>
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate text-amber-700 dark:text-yellow-400 hover:underline font-mono"
                >
                  {sourceUrl}
                </a>
              </div>
              <ExternalLink size={12} className="text-zinc-400 shrink-0" />
            </div>
          )}

          {/* Initial Empty State */}
          {!selectedMode && !isLoading && !errorMsg && (
            <div className="py-8 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.08] flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400">
                <Sparkles size={22} />
              </div>
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                เลือกโหมดการตรวจสอบด้านบนเพื่อเริ่มเทียบแหล่งข่าว
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                ระบบจะใช้ AI ค้นหาข่าวที่คล้ายกันจากหลายสำนักข่าวและเว็บไซต์อ้างอิง พร้อมแสดงลิงก์ต้นทางให้คุณกดเข้าไปอ่านและตรวจสอบด้วยตนเองได้ทันที
              </p>
            </div>
          )}

          {/* Loading State */}
          {isLoading && (
            <div className="py-10 flex flex-col items-center justify-center text-center space-y-3">
              <div className="relative">
                <div className="w-12 h-12 rounded-full border-2 border-emerald-500/20 border-t-emerald-500 animate-spin" />
                <ShieldCheck
                  size={20}
                  className="text-emerald-600 dark:text-emerald-400 absolute inset-0 m-auto"
                />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {loadingMode === 'deep'
                    ? 'กำลังดึงข่าวจาก SerpApi และวิเคราะห์เชิงลึกด้วย Google AI...'
                    : 'กำลังค้นหาแหล่งข่าวอ้างอิงและวิเคราะห์ด้วย Google AI...'}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  อาจใช้เวลาประมาณ 3–10 วินาที เพื่อเปรียบเทียบข้อมูลจากหลายแหล่งข่าว
                </p>
              </div>
            </div>
          )}

          {/* Error State */}
          {!isLoading && errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="font-semibold">{errorMsg}</p>
                {selectedMode && (
                  <button
                    type="button"
                    onClick={() => runVerification(selectedMode, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white font-semibold transition-colors"
                  >
                    <RefreshCw size={11} />
                    <span>ลองใหม่อีกครั้ง</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Verification Results */}
          {!isLoading && activeResult && verdictStyle && VerdictIcon && (
            <div className="space-y-4">
              {/* Verdict Banner */}
              <div
                className={`p-3.5 sm:p-4 rounded-xl border ${verdictStyle.bg} ${verdictStyle.border}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className={`flex items-center gap-2 font-bold text-sm ${verdictStyle.text}`}>
                    <VerdictIcon size={17} className="shrink-0" />
                    <span>{activeResult.verdict_label}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/70 dark:bg-black/30 border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-300">
                      {CONFIDENCE_LABELS[activeResult.confidence]}
                    </span>
                    <button
                      type="button"
                      onClick={() => runVerification(activeResult.mode, true)}
                      title="ตรวจสอบใหม่ (ไม่ใช้แคช)"
                      className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 text-zinc-500 dark:text-zinc-400 transition-colors"
                    >
                      <RefreshCw size={12} />
                    </button>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                  {activeResult.summary}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-black/5 dark:border-white/10">
                  {activeResult.providers_used.map((p) => (
                    <span
                      key={p}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/80 dark:bg-black/30 text-zinc-600 dark:text-zinc-300 border border-black/5 dark:border-white/10"
                    >
                      ✓ {p}
                    </span>
                  ))}
                  <span className="ml-auto text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                    พบ {activeResult.sources.length} แหล่งอ้างอิง
                  </span>
                </div>
              </div>

              {/* Key Findings */}
              {activeResult.key_findings.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                    <span>ข้อเท็จจริงและประเด็นที่พบจากแหล่งข่าว</span>
                  </h3>
                  <ul className="space-y-1.5">
                    {activeResult.key_findings.map((item, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-white/[0.02] border border-zinc-200/80 dark:border-white/[0.06] rounded-lg px-3 py-2 leading-relaxed flex items-start gap-2"
                      >
                        <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold shrink-0">
                          {idx + 1}.
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Discrepancies / Cautions */}
              {activeResult.discrepancies.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-amber-700 dark:text-yellow-400 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle size={13} />
                    <span>ข้อสังเกต / จุดที่ควรตรวจสอบเพิ่มเติม</span>
                  </h3>
                  <ul className="space-y-1.5">
                    {activeResult.discrepancies.map((item, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-amber-900 dark:text-yellow-200 bg-amber-50/80 dark:bg-yellow-500/10 border border-amber-200 dark:border-yellow-500/25 rounded-lg px-3 py-2 leading-relaxed"
                      >
                        • {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Reference News Sources List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                    <Newspaper size={14} className="text-sky-600 dark:text-sky-400" />
                    <span>แหล่งข่าวและข้อมูลอ้างอิงที่คล้ายกัน (กดเพื่อเปิดอ่าน)</span>
                  </h3>
                  {activeResult.mode === 'standard' && (
                    <button
                      type="button"
                      onClick={() => runVerification('deep')}
                      className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
                    >
                      <Microscope size={12} />
                      <span>หาแหล่งข่าวเพิ่มด้วยโหมดเชิงลึก</span>
                    </button>
                  )}
                </div>

                {activeResult.sources.length === 0 ? (
                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-white/[0.02] border border-zinc-200 dark:border-white/[0.06] text-center text-xs text-zinc-500">
                    ยังไม่พบลิงก์ข่าวที่ตรงกันโดยตรง ลองกดปุ่ม{' '}
                    <button
                      type="button"
                      onClick={() => runVerification('deep')}
                      className="text-sky-600 dark:text-sky-400 font-semibold underline"
                    >
                      ตรวจสอบเชิงลึก (AI + SerpApi)
                    </button>{' '}
                    เพื่อค้นหาจากหลายสำนักข่าวเพิ่มเติม
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2">
                    {activeResult.sources.map((src, idx) => {
                      const badge = PROVIDER_BADGE[src.provider];
                      return (
                        <a
                          key={`${src.url}-${idx}`}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group block p-3 rounded-xl bg-white dark:bg-[#14171f] border border-zinc-200 dark:border-white/[0.08] hover:border-amber-400 dark:hover:border-yellow-500/40 hover:bg-amber-50/30 dark:hover:bg-white/[0.04] transition-all"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono mb-1">
                              <span className="font-bold text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-white/[0.06] px-1.5 py-0.5 rounded">
                                {src.source}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border ${badge.className}`}>
                                {badge.label}
                              </span>
                              {src.date && (
                                <span className="text-zinc-500 dark:text-zinc-400">{src.date}</span>
                              )}
                            </div>
                            <ExternalLink
                              size={13}
                              className="text-zinc-400 group-hover:text-amber-600 dark:group-hover:text-yellow-400 shrink-0 mt-0.5 transition-colors"
                            />
                          </div>

                          <div className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-amber-700 dark:group-hover:text-yellow-300 leading-snug line-clamp-2 transition-colors">
                            {src.title}
                          </div>

                          {src.snippet && (
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                              {src.snippet}
                            </p>
                          )}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Search Queries Used */}
              {activeResult.search_queries.length > 0 && (
                <div className="pt-2 border-t border-zinc-200 dark:border-white/[0.06]">
                  <div className="text-[10px] font-mono text-zinc-500 mb-1.5">คำค้นหาที่ใช้ตรวจสอบ:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeResult.search_queries.map((q, i) => (
                      <span
                        key={i}
                        className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-white/[0.06]"
                      >
                        {q}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-2.5 bg-zinc-50 dark:bg-black/30 border-t border-zinc-200 dark:border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-500 shrink-0">
          <span>ผลวิเคราะห์สร้างโดย AI เพื่อช่วยเทียบเคียงแหล่งอ้างอิง โปรดกดอ่านจากต้นทางประกอบด้วย</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-zinc-200 dark:bg-white/[0.08] hover:bg-zinc-300 dark:hover:bg-white/[0.14] text-zinc-800 dark:text-zinc-200 font-semibold transition-colors shrink-0 ml-2"
          >
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}
