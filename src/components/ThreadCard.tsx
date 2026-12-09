'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Thread } from '@/types';
import {
  ChevronUp,
  ChevronDown,
  MessageSquare,
  ExternalLink,
  Clock,
  Flag,
  AlertTriangle,
  Eye,
  EyeOff,
  Share2,
  Bookmark,
  Check,
  Film,
  Image as ImageIcon,
  Pin,
  Edit3,
  Trash2,
  BarChart2,
  Lock,
  Unlock,
  ShieldCheck,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { AuthorIdentityChip } from './IdentityAvatar';
import ThreadPoll from './ThreadPoll';
import ThreadJobBox from './ThreadJobBox';
import ThreadMarketBox from './ThreadMarketBox';
import { isThreadAuthor } from '@/lib/privacy';
import { useSettings } from '@/lib/settings';
import { useAuth } from '@/lib/authContext';

const ReportModal = dynamic(() => import('./ReportModal'), { ssr: false });
const EditThreadModal = dynamic(() => import('./EditThreadModal'), { ssr: false });
const DeleteThreadModal = dynamic(() => import('./DeleteThreadModal'), { ssr: false });
const VerifyReferenceModal = dynamic(() => import('./VerifyReferenceModal'), { ssr: false });

interface ThreadCardProps {
  thread: Thread;
  layout?: 'card' | 'compact';
  onVoteChange?: (id: string, score: number) => void;
  onThreadDeleted?: (id: string) => void;
  onThreadUpdated?: (thread: Thread) => void;
}

export default function ThreadCard({
  thread: initialThread,
  layout,
  onVoteChange,
  onThreadDeleted,
  onThreadUpdated,
}: ThreadCardProps) {
  const { settings } = useSettings();
  const { user, openAuthModal } = useAuth();
  const activeLayout = layout || settings.feedLayout;

  const [thread, setThread] = useState<Thread>(initialThread);
  const isLoginRestricted = Boolean(thread.requires_login && !user);
  const [isDeleted, setIsDeleted] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [isAuthor, setIsAuthor] = useState(false);

  useEffect(() => {
    setThread(initialThread);
    const isOwnerAccount = Boolean(
      user && initialThread.author_user_id && user.id === initialThread.author_user_id
    );
    setIsAuthor(isThreadAuthor(initialThread.id) || isOwnerAccount);
  }, [initialThread, user]);

  const [score, setScore] = useState(thread.score);
  const [userVote, setUserVote] = useState<'up' | 'down' | null>(null);
  const [isVoting, setIsVoting] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [isHidden, setIsHidden] = useState(thread.is_hidden === 1);
  const [forceReveal, setForceReveal] = useState(false);
  const [reportCount, setReportCount] = useState(thread.report_count);
  const [isSaved, setIsSaved] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isMediaRevealed, setIsMediaRevealed] = useState(!settings.blurMedia);

  const getRemainingTime = () => {
    const expires = new Date(thread.expires_at).getTime();
    const now = Date.now();
    const diff = expires - now;
    if (diff <= 0) return 'หมดอายุแล้ว';

    const hours = Math.floor(diff / (1000 * 60 * 60));
    if (hours < 24) {
      return `${hours}h เหลือ`;
    }
    const days = Math.floor(hours / 24);
    return `${days}d เหลือ`;
  };

  const getTimeAgo = () => {
    const created = new Date(thread.created_at).getTime();
    const diffSec = Math.floor((Date.now() - created) / 1000);
    if (diffSec < 60) return 'เมื่อสักครู่';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h`;
    return `${Math.floor(diffHr / 24)}d`;
  };

  const handleVote = async (type: 'up' | 'down') => {
    if (isVoting) return;

    const isCancel = userVote === type;
    const nextType: 'up' | 'down' | 'cancel' = isCancel ? 'cancel' : type;
    const prevVote = userVote;

    setIsVoting(true);
    const voteDelta = isCancel
      ? (prevVote === 'up' ? -1 : 1)
      : prevVote === null
      ? (type === 'up' ? 1 : -1)
      : (type === 'up' ? 2 : -2);

    setScore((prev) => prev + voteDelta);
    setUserVote(isCancel ? null : type);

    try {
      const res = await fetch(`/api/threads/${thread.id}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: nextType, prev_vote: prevVote }),
      });
      const data = await res.json();
      if (res.ok && data.score !== undefined) {
        setScore(data.score);
        if (onVoteChange) onVoteChange(thread.id, data.score);
      }
    } catch {
      setScore((prev) => prev - voteDelta);
      setUserVote(prevVote);
    } finally {
      setIsVoting(false);
    }
  };

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      const url = `${window.location.origin}/thread/${thread.id}`;
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleToggleSave = () => {
    setIsSaved(!isSaved);
  };

  const cleanCategory = (thread.category || 'general').replace(/^[zr]\//i, '');
  const subredditName = `z/${cleanCategory}`;
  const cleanAlias = (thread.author_alias || 'ผู้ไม่ประสงค์ออกนาม').replace(/^u\//, '');

  const handleThreadUpdated = (updated: Thread) => {
    setThread(updated);
    if (onThreadUpdated) onThreadUpdated(updated);
  };

  const handleThreadDeleted = (id: string) => {
    setIsDeleted(true);
    if (onThreadDeleted) onThreadDeleted(id);
  };

  if (isDeleted) return null;

  const isVideo =
    thread.media_type === 'video' ||
    (thread.media_url && /\.(mp4|webm|mov)$/i.test(thread.media_url));

  const isImage =
    thread.media_type === 'image' ||
    (thread.media_url && /\.(jpg|jpeg|png|webp|gif)$/i.test(thread.media_url));

  // COMPACT ROW VIEW (Activated via Settings or Feed toggle)
  if (activeLayout === 'compact') {
    return (
      <article
        className={`w-full max-w-full overflow-hidden rounded-lg px-2.5 sm:px-3 py-2.5 transition-all relative group shadow-sm flex items-center gap-2 sm:gap-3.5 ${
          thread.is_pinned === 1
            ? 'border border-red-300 dark:border-red-500/40 border-l-4 border-l-red-600 dark:border-l-red-500 bg-red-50/40 dark:bg-[#101217]'
            : 'bg-white dark:bg-[#101217] border border-zinc-200 dark:border-white/[0.06] hover:border-zinc-300 dark:hover:border-white/[0.15]'
        }`}
      >
        {/* Upvote & Score Compact Pill */}
        <div className="flex items-center gap-1 bg-zinc-100 dark:bg-black/50 border border-zinc-200 dark:border-white/[0.08] rounded px-1.5 py-0.5 shrink-0">
          <button
            onClick={() => handleVote('up')}
            disabled={isVoting}
            className={`p-0.5 rounded transition-colors ${
              userVote === 'up' ? 'text-amber-600 dark:text-yellow-400' : 'text-zinc-500 hover:text-amber-600 dark:hover:text-yellow-400'
            }`}
            title="Upvote"
          >
            <ChevronUp size={13} strokeWidth={2.5} />
          </button>
          <span
            className={`text-xs font-mono font-bold tabular-nums min-w-[1.2rem] text-center ${
              score > 0 ? 'text-amber-600 dark:text-yellow-400' : score < 0 ? 'text-red-600 dark:text-red-400' : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            {score}
          </span>
          <button
            onClick={() => handleVote('down')}
            disabled={isVoting}
            className={`p-0.5 rounded transition-colors ${
              userVote === 'down' ? 'text-red-600 dark:text-red-400' : 'text-zinc-500 hover:text-red-600 dark:hover:text-red-400'
            }`}
            title="Downvote"
          >
            <ChevronDown size={13} strokeWidth={2.5} />
          </button>
        </div>

        {/* Media Thumbnail Pill (If media exists) */}
        {thread.media_url && (
          <div
            onClick={(e) => {
              if (isLoginRestricted) {
                e.stopPropagation();
                openAuthModal('login');
              } else {
                setIsMediaRevealed(true);
              }
            }}
            className="w-10 h-10 rounded-md bg-zinc-100 dark:bg-black/60 border border-zinc-200 dark:border-white/[0.08] overflow-hidden shrink-0 flex items-center justify-center relative cursor-pointer group/thumb"
            title={isLoginRestricted ? 'สื่อถูกล็อกสำหรับสมาชิก - คลิกเพื่อเข้าสู่ระบบ' : 'คลิกเพื่อดูรูปภาพ'}
          >
            {isLoginRestricted ? (
              <div className="relative w-full h-full flex items-center justify-center bg-black/60">
                <div className="absolute inset-0 filter blur-md scale-125 opacity-25">
                  {isImage && <img src={thread.media_url} alt="" className="w-full h-full object-cover" />}
                </div>
                <Lock size={13} className="text-amber-400 relative z-10" />
              </div>
            ) : isVideo ? (
              <Film size={15} className="text-amber-600 dark:text-yellow-400" />
            ) : isImage ? (
              <img
                src={thread.media_url}
                alt=""
                className={`w-full h-full object-cover ${
                  settings.blurMedia && !isMediaRevealed ? 'filter blur-sm scale-110' : ''
                }`}
              />
            ) : (
              <ImageIcon size={15} className="text-zinc-400" />
            )}
          </div>
        )}

        {/* Text Details & Metadata */}
        <div className="flex-1 min-w-0 overflow-hidden">
          <div className="flex items-center gap-1.5 flex-wrap">
            {thread.is_pinned === 1 && (
              <span className="text-[9px] font-mono font-bold text-red-700 dark:text-red-400 bg-red-100 dark:bg-red-950/60 px-1 py-0.2 rounded border border-red-200 dark:border-red-500/30 flex items-center gap-1">
                <Pin size={9} />
                <span>PIN</span>
              </span>
            )}
            <Link
              href={`/?category=${cleanCategory}`}
              prefetch={false}
              className="font-mono font-bold text-[11px] text-amber-700 dark:text-yellow-400 hover:underline shrink-0"
            >
              {subredditName}
            </Link>
            <span className="text-zinc-300 dark:text-zinc-600 text-[10px]">•</span>
            <Link
              href={`/thread/${thread.id}`}
              prefetch={false}
              className={`font-semibold text-zinc-900 dark:text-zinc-100 hover:text-red-600 dark:hover:text-white truncate max-w-full focus-visible:underline ${
                settings.fontSize === 'comfortable' ? 'text-sm' : 'text-xs'
              }`}
            >
              {thread.title}
            </Link>
            {thread.flair && (
              <span className="px-1 py-0.2 rounded text-[9px] font-semibold border text-amber-700 dark:text-yellow-400 bg-amber-50 dark:bg-yellow-500/10 border-amber-200 dark:border-yellow-500/25">
                {thread.flair}
              </span>
            )}
            {thread.requires_login && (
              <span
                className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold border flex items-center gap-1 shrink-0 ${
                  user
                    ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25'
                    : 'text-amber-700 dark:text-yellow-400 bg-amber-50 dark:bg-yellow-500/10 border-amber-200 dark:border-yellow-500/25'
                }`}
                title={user ? 'คุณล็อกอินแล้ว - ดูสื่อได้ทันที' : 'จำกัดเฉพาะสมาชิกที่ Login แล้ว'}
              >
                {user ? <Unlock size={9} /> : <Lock size={9} />}
                <span>{user ? 'ปลดล็อก' : 'เฉพาะสมาชิก'}</span>
              </span>
            )}
            {thread.poll && (
              <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-50 dark:bg-yellow-500/10 text-amber-700 dark:text-yellow-400 border border-amber-200 dark:border-yellow-500/25 flex items-center gap-1 shrink-0">
                <BarChart2 size={9} />
                <span>โพล ({thread.poll.total_votes || 0})</span>
              </span>
            )}
            {thread.job && (
              <span
                className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold border flex items-center gap-1 shrink-0 ${
                  thread.job.job_type === 'hiring'
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/25'
                    : 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/25'
                }`}
              >
                <span>
                  {thread.job.job_type === 'hiring' ? '💼 เสนองาน' : '🛠️ รับงาน'}
                  {thread.job.budget ? ` • ${thread.job.budget}` : ''}
                </span>
              </span>
            )}
            {thread.source_url && (
              <a
                href={thread.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] font-mono text-zinc-500 hover:text-amber-600 dark:hover:text-yellow-400 hidden sm:inline-flex items-center gap-0.5"
              >
                <ExternalLink size={9} />
                <span>{thread.source_url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 18)}</span>
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-zinc-500 font-mono mt-0.5">
            <AuthorIdentityChip
              alias={cleanAlias}
              avatarIcon={thread.author_avatar}
              avatarUrl={thread.author_avatar_url}
              username={thread.author_username}
              frame={thread.author_frame}
              nameColor={thread.author_name_color}
              badge={thread.author_badge}
              avatarSize="xs"
              prefix="u/"
            />
            <span>•</span>
            <span>{getTimeAgo()}</span>
            {thread.is_edited === 1 && (
              <>
                <span>•</span>
                <span className="text-[10px] text-zinc-500 italic font-mono">(แก้ไขแล้ว)</span>
              </>
            )}
            <span>•</span>
            <Link href={`/thread/${thread.id}`} prefetch={false} className="hover:text-amber-600 dark:hover:text-yellow-400 flex items-center gap-1">
              <MessageSquare size={10} />
              <span>{thread.comment_count || 0} คอมเมนต์</span>
            </Link>
            <span>•</span>
            <button
              type="button"
              onClick={() => setShowVerifyModal(true)}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 text-zinc-500 flex items-center gap-1 transition-colors"
              title="ตรวจสอบข้อมูลอ้างอิงจากหลายแหล่งข่าว"
            >
              <ShieldCheck size={10} />
              <span>ตรวจสอบ</span>
            </button>
            {isAuthor && (
              <>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className="hover:text-amber-600 dark:hover:text-yellow-400 text-zinc-500 transition-colors p-0.5"
                  title="แก้ไขโพสต์"
                >
                  <Edit3 size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="hover:text-red-600 dark:hover:text-red-400 text-zinc-500 transition-colors p-0.5"
                  title="ลบโพสต์"
                >
                  <Trash2 size={11} />
                </button>
              </>
            )}
            <span className="ml-auto text-orange-600 dark:text-orange-400 flex items-center gap-1">
              <Clock size={10} />
              <span>{getRemainingTime()}</span>
            </span>
          </div>
        </div>

        {showReportModal && (
          <ReportModal
            isOpen={showReportModal}
            onClose={() => setShowReportModal(false)}
            targetType="thread"
            targetId={thread.id}
            targetTitle={thread.title}
            onReportSuccess={(newCount, hidden) => {
              setReportCount(newCount);
              if (hidden) setIsHidden(true);
            }}
          />
        )}

        {showEditModal && (
          <EditThreadModal
            isOpen={showEditModal}
            onClose={() => setShowEditModal(false)}
            thread={thread}
            onThreadUpdated={handleThreadUpdated}
          />
        )}

        {showDeleteModal && (
          <DeleteThreadModal
            isOpen={showDeleteModal}
            onClose={() => setShowDeleteModal(false)}
            thread={thread}
            onThreadDeleted={handleThreadDeleted}
          />
        )}

        {showVerifyModal && (
          <VerifyReferenceModal
            isOpen={showVerifyModal}
            onClose={() => setShowVerifyModal(false)}
            threadId={thread.id}
            threadTitle={thread.title}
            threadCategory={cleanCategory}
            sourceUrl={thread.source_url}
          />
        )}
      </article>
    );
  }

  // STANDARD CARD VIEW

  return (
    <article
      className={`w-full max-w-full overflow-hidden rounded-xl p-3 sm:p-4.5 transition-all duration-200 relative group shadow-sm ${
        thread.is_pinned === 1
          ? 'border border-red-300 dark:border-red-500/40 border-l-4 border-l-red-600 dark:border-l-red-500 bg-gradient-to-r from-red-50 via-white to-white dark:from-red-950/20 dark:via-[#0e1015] dark:to-[#0e1015] dark:shadow-[0_0_16px_rgba(239,68,68,0.1)]'
          : 'bg-white dark:bg-[#0e1015]/90 hover:bg-zinc-50/70 dark:hover:bg-[#12151d] border border-zinc-200 dark:border-white/[0.08] hover:border-zinc-300 dark:hover:border-white/[0.18] hover:shadow-md dark:hover:shadow-xl dark:hover:shadow-black/50'
      }`}
    >
      {/* Pinned Breaking News Header Ribbon */}
      {thread.is_pinned === 1 && (
        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-red-200/70 dark:border-white/[0.06] text-xs">
          <span className="relative flex h-2 w-2">
            <span className={`absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75 ${settings.reduceMotion ? '' : 'animate-ping'}`}></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
          </span>
          <span className="text-[11px] font-mono font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5">
            <Pin size={11} />
            <span>ข่าวด่วนปักหมุด</span>
          </span>
          {thread.source_url && (
            <span className="ml-auto text-[10px] font-mono text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-white/[0.03] px-2 py-0.5 rounded border border-zinc-200 dark:border-white/[0.08] flex items-center gap-1">
              <span>แหล่งข่าวอ้างอิง</span>
            </span>
          )}
        </div>
      )}
      {/* Hidden Banner */}
      {isHidden && !forceReveal && (
        <div className="bg-red-50 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 rounded-lg p-2.5 mb-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-red-600 dark:text-red-400 shrink-0" />
            <span>กระทู้นี้ถูกซ่อนอัตโนมัติเนื่องจากมีผู้รายงานครบ 5 ครั้ง</span>
          </div>
          <button
            onClick={() => setForceReveal(true)}
            className="flex items-center gap-1 px-2 py-1 bg-white dark:bg-white/[0.06] hover:bg-zinc-100 dark:hover:bg-white/[0.1] rounded border border-red-200 dark:border-transparent text-[11px] text-zinc-800 dark:text-zinc-200 transition-colors"
          >
            <Eye size={12} />
            <span>ดูเนื้อหา</span>
          </button>
        </div>
      )}

      <div className={`flex gap-2.5 sm:gap-3.5 min-w-0 ${isHidden && !forceReveal ? 'opacity-30 blur-[1px]' : ''}`}>
        
        {/* Reddit Left-Hand Vote Column */}
        <div className="flex flex-col items-center bg-zinc-100 dark:bg-black/50 border border-zinc-200 dark:border-white/[0.07] rounded-lg p-1 self-start shrink-0 backdrop-blur-sm shadow-inner">
          <button
            onClick={() => handleVote('up')}
            disabled={isVoting}
            className={`p-1 rounded transition-all active:scale-95 ${
              userVote === 'up'
                ? 'text-amber-600 dark:text-yellow-400 bg-amber-500/15 dark:bg-yellow-500/20 shadow-[0_0_8px_rgba(250,204,21,0.2)]'
                : 'text-zinc-500 hover:text-amber-600 dark:hover:text-yellow-400 hover:bg-zinc-200/70 dark:hover:bg-white/[0.04]'
            }`}
            title="Upvote"
            aria-label="Upvote"
          >
            <ChevronUp size={18} strokeWidth={2.5} />
          </button>

          <span
            className={`text-xs font-mono font-bold tabular-nums my-0.5 ${
              score > 0
                ? 'text-amber-600 dark:text-yellow-400'
                : score < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            {score}
          </span>

          <button
            onClick={() => handleVote('down')}
            disabled={isVoting}
            className={`p-1 rounded transition-all active:scale-95 ${
              userVote === 'down'
                ? 'text-red-600 dark:text-red-400 bg-red-500/15 dark:bg-red-500/20 shadow-[0_0_8px_rgba(239,68,68,0.2)]'
                : 'text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-200/70 dark:hover:bg-white/[0.04]'
            }`}
            title="Downvote"
            aria-label="Downvote"
          >
            <ChevronDown size={18} strokeWidth={2.5} />
          </button>
        </div>

        {/* Post Content Body */}
        <div className="flex-1 min-w-0 overflow-hidden">
          
          {/* Reddit-style Header Line: z/community • u/author • time ago */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1.5 text-xs">
            <Link
              href={`/?category=${cleanCategory}`}
              prefetch={false}
              className="font-mono font-bold text-xs text-amber-700 dark:text-yellow-400 hover:underline"
            >
              {subredditName}
            </Link>

            <span className="text-zinc-300 dark:text-zinc-600">•</span>

            <div className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400 font-mono text-[11px]">
              <AuthorIdentityChip
                alias={cleanAlias}
                avatarIcon={thread.author_avatar}
                avatarUrl={thread.author_avatar_url}
                username={thread.author_username}
                frame={thread.author_frame}
                nameColor={thread.author_name_color}
                badge={thread.author_badge}
                avatarSize="xs"
                prefix="u/"
              />
            </div>

            <span className="text-zinc-300 dark:text-zinc-600">•</span>

            <span className="font-mono text-zinc-500 text-[11px] tabular-nums">
              {getTimeAgo()}
            </span>

            {thread.is_edited === 1 && (
              <>
                <span className="text-zinc-300 dark:text-zinc-600">•</span>
                <span className="text-[10px] text-zinc-500 italic font-mono">
                  (แก้ไขแล้ว)
                </span>
              </>
            )}

            {/* Flair tag if provided */}
            {thread.flair && (
              <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold border text-amber-700 dark:text-yellow-400 bg-amber-50 dark:bg-yellow-500/10 border-amber-200 dark:border-yellow-500/25 ml-1">
                {thread.flair}
              </span>
            )}

            {/* Login-Only / Members-Only badge */}
            {thread.requires_login && (
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold border flex items-center gap-1 ml-1 ${
                  user
                    ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25'
                    : 'text-amber-700 dark:text-yellow-400 bg-amber-50 dark:bg-yellow-500/10 border-amber-200 dark:border-yellow-500/25'
                }`}
                title={user ? 'คุณเข้าสู่ระบบแล้ว - สื่อปลดล็อกแล้ว' : 'จำกัดเฉพาะสมาชิกที่ Login แล้ว (สื่อถูกเบลอ)'}
              >
                {user ? <Unlock size={10} /> : <Lock size={10} />}
                <span>{user ? 'ปลดล็อกแล้ว (สมาชิก)' : 'เฉพาะสมาชิก'}</span>
              </span>
            )}

            {/* Expiration badge (Touch of Orange) */}
            <div className="flex items-center gap-1 font-mono text-[10px] text-orange-600 dark:text-orange-400 ml-auto bg-orange-50 dark:bg-orange-500/10 px-2 py-0.5 rounded border border-orange-200 dark:border-orange-500/20 tabular-nums">
              <Clock size={11} className="text-orange-600 dark:text-orange-400" />
              <span>{getRemainingTime()}</span>
            </div>
          </div>

          {/* Post Title */}
          <Link href={`/thread/${thread.id}`} prefetch={false} className="block group/link focus-visible:outline-none focus-visible:underline">
            <h2 className={`font-semibold text-zinc-900 dark:text-zinc-100 group-hover/link:text-red-600 dark:group-hover/link:text-white transition-colors line-clamp-2 leading-snug mb-1.5 ${
              settings.fontSize === 'comfortable' ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
            }`}>
              {thread.title}
            </h2>
          </Link>

          {/* Post Snippet */}
          {thread.content && (
            <p className={`text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed mb-2.5 ${
              settings.fontSize === 'comfortable' ? 'text-sm' : 'text-xs'
            }`}>
              {thread.content}
            </p>
          )}

          {/* Media Preview: Image or Video with Auto-Blur & Login Gate Support */}
          {thread.media_url && (
            <div className="mb-3 rounded-lg overflow-hidden border border-zinc-200 dark:border-white/[0.08] bg-zinc-100 dark:bg-black/40 relative">
              {isLoginRestricted ? (
                /* Login Required Blur Gate */
                <div className="relative group/blur overflow-hidden">
                  <div className="filter blur-2xl scale-125 pointer-events-none select-none max-h-80 overflow-hidden opacity-30">
                    {isVideo ? (
                      <video src={thread.media_url} className="w-full max-h-80 object-cover" />
                    ) : (
                      <img src={thread.media_url} alt="" className="w-full max-h-80 object-cover" />
                    )}
                  </div>
                  <div className="absolute inset-0 bg-black/75 backdrop-blur-md flex flex-col items-center justify-center p-5 text-center z-10">
                    <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 mb-2 shadow-lg">
                      <Lock size={18} />
                    </div>
                    <div className="text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 mb-1">
                      <span>ภาพหรือวิดีโอนี้สำหรับสมาชิกเท่านั้น</span>
                    </div>
                    <p className="text-[11px] text-zinc-300 max-w-sm mb-2.5">
                      ผู้โพสต์ตั้งค่าให้ดูได้เฉพาะผู้ใช้ที่ Login แล้ว สื่อจึงถูกเบลอไว้สำหรับผู้เยี่ยมชม
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openAuthModal('login');
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                    >
                      <Lock size={12} />
                      <span>เข้าสู่ระบบเพื่อปลดล็อกสื่อ</span>
                    </button>
                  </div>
                </div>
              ) : settings.blurMedia && !isMediaRevealed ? (
                <div className="relative group/blur">
                  <div className="filter blur-xl scale-110 pointer-events-none select-none max-h-80 overflow-hidden opacity-40">
                    {isVideo ? (
                      <video src={thread.media_url} className="w-full max-h-80 object-cover" />
                    ) : (
                      <img src={thread.media_url} alt="" className="w-full max-h-80 object-cover" />
                    )}
                  </div>
                  <div className="absolute inset-0 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center p-4 text-center">
                    <button
                      type="button"
                      onClick={() => setIsMediaRevealed(true)}
                      className="px-3.5 py-1.5 rounded-lg bg-yellow-400 text-zinc-950 hover:bg-yellow-300 font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg active:scale-95"
                    >
                      <Eye size={14} />
                      <span>แตะเพื่อแสดงสื่อ (Auto-Blur Active)</span>
                    </button>
                    <p className="text-[11px] text-zinc-400 mt-1.5">
                      เปิดโหมดเบลอสื่อเริ่มต้นไว้ เพื่อความปลอดภัยในที่สาธารณะ
                    </p>
                  </div>
                </div>
              ) : (
                <div className="relative">
                  {isVideo ? (
                    <div className="relative group/video">
                      <video
                        src={thread.media_url}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full max-h-80 object-contain bg-black"
                      />
                      <div className="absolute top-2 left-2 bg-black/70 backdrop-blur-sm px-2 py-0.5 rounded text-[10px] font-mono text-yellow-400 flex items-center gap-1 pointer-events-none">
                        <Film size={11} />
                        <span>VIDEO</span>
                      </div>
                    </div>
                  ) : isImage ? (
                    <div className="relative group/img cursor-pointer" onClick={() => window.open(thread.media_url!, '_blank')}>
                      <img
                        src={thread.media_url}
                        alt={thread.title}
                        loading="lazy"
                        className="w-full max-h-80 object-cover hover:scale-[1.01] transition-transform duration-300"
                      />
                      <div className="absolute top-2 left-2 bg-black/70 backdrop-blur-sm px-2 py-0.5 rounded text-[10px] font-mono text-zinc-300 flex items-center gap-1 pointer-events-none">
                        <ImageIcon size={11} />
                        <span>IMAGE</span>
                      </div>
                    </div>
                  ) : null}

                  {/* Re-blur toggle button if blurMedia is enabled */}
                  {settings.blurMedia && (
                    <button
                      type="button"
                      onClick={() => setIsMediaRevealed(false)}
                      className="absolute top-2 right-2 bg-black/75 hover:bg-black text-zinc-300 hover:text-white px-2 py-0.5 rounded text-[10px] font-mono border border-white/[0.1] flex items-center gap-1 transition-colors"
                      title="ซ่อนและเบลอสื่อกลับ"
                    >
                      <EyeOff size={11} />
                      <span>เบลอกลับ</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Community Poll (if enabled) */}
          {thread.poll && (
            <div className="mb-2.5">
              <ThreadPoll
                threadId={thread.id}
                poll={thread.poll}
                onPollUpdated={(updated) => {
                  setThread((prev) => ({ ...prev, poll: updated }));
                }}
              />
            </div>
          )}

          {/* Job Marketplace Card (if enabled) */}
          {thread.job && (
            <div className="mb-2.5">
              <ThreadJobBox threadId={thread.id} job={thread.job} />
            </div>
          )}

          {/* Marketplace Listing Card (if enabled) */}
          {thread.market && (
            <div className="mb-2.5">
              <ThreadMarketBox threadId={thread.id} market={thread.market} />
            </div>
          )}

          {/* External Link Pill (Reddit Style) */}
          {thread.source_url && (
            <div className="mb-2.5">
              <a
                href={thread.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-amber-700 dark:hover:text-yellow-400 bg-zinc-100 dark:bg-white/[0.02] hover:bg-zinc-200/70 dark:hover:bg-white/[0.05] border border-zinc-200 dark:border-white/[0.06] hover:border-amber-400/50 dark:hover:border-yellow-500/25 px-2.5 py-1 rounded-md transition-colors"
              >
                <ExternalLink size={12} className="text-amber-600 dark:text-yellow-400" />
                <span className="truncate max-w-xs font-mono">
                  {thread.source_url.replace(/^https?:\/\/(www\.)?/, '')}
                </span>
              </a>
            </div>
          )}

          {/* Reddit Action Bar: Comments, Share, Save, Report */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3.5 pt-2 border-t border-zinc-200/70 dark:border-white/[0.04] text-xs">
            <Link
              href={`/thread/${thread.id}`}
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 hover:text-amber-600 dark:hover:text-yellow-400 transition-colors p-1 rounded hover:bg-zinc-100 dark:hover:bg-white/[0.03] shrink-0"
            >
              <MessageSquare size={14} className="shrink-0" />
              <span className="font-mono text-[11px] tabular-nums font-semibold">
                {thread.comment_count || 0} ความคิดเห็น
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setShowVerifyModal(true)}
              className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 border border-emerald-200/80 dark:border-emerald-500/25 transition-colors px-2 py-1 rounded-md shrink-0 font-semibold"
              title="ตรวจสอบข้อมูลและเทียบเคียงแหล่งข่าวอ้างอิงด้วย AI"
            >
              <ShieldCheck size={14} className="shrink-0" />
              <span className="text-[11px]">ตรวจสอบ</span>
            </button>

            <button
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 hover:text-amber-600 dark:hover:text-yellow-400 transition-colors p-1 rounded hover:bg-zinc-100 dark:hover:bg-white/[0.03] shrink-0"
            >
              {copiedLink ? <Check size={14} className="text-amber-600 dark:text-yellow-400 shrink-0" /> : <Share2 size={14} className="shrink-0" />}
              <span className="text-[11px]">{copiedLink ? 'คัดลอกแล้ว' : 'แชร์'}</span>
            </button>

            <button
              onClick={handleToggleSave}
              className={`inline-flex items-center gap-1.5 transition-colors p-1 rounded hover:bg-zinc-100 dark:hover:bg-white/[0.03] shrink-0 ${
                isSaved ? 'text-amber-600 dark:text-yellow-400 font-semibold' : 'text-zinc-600 dark:text-zinc-400 hover:text-amber-600 dark:hover:text-yellow-400'
              }`}
            >
              <Bookmark size={14} className="shrink-0" />
              <span className="text-[11px]">{isSaved ? 'บันทึกแล้ว' : 'บันทึก'}</span>
            </button>

            {isAuthor && (
              <>
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 hover:text-amber-600 dark:hover:text-yellow-400 transition-colors p-1 rounded hover:bg-zinc-100 dark:hover:bg-white/[0.03] shrink-0"
                  title="แก้ไขโพสต์นี้"
                >
                  <Edit3 size={13} className="shrink-0" />
                  <span className="text-[11px]">แก้ไข</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-colors p-1 rounded hover:bg-zinc-100 dark:hover:bg-white/[0.03] shrink-0"
                  title="ลบโพสต์นี้"
                >
                  <Trash2 size={13} className="shrink-0" />
                  <span className="text-[11px]">ลบ</span>
                </button>
              </>
            )}

            <div className="ml-auto flex items-center gap-2 shrink-0">
              {forceReveal && isHidden && (
                <button
                  onClick={() => setForceReveal(false)}
                  className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
                >
                  <EyeOff size={12} />
                  <span>ซ่อนกลับ</span>
                </button>
              )}

              <button
                onClick={() => setShowReportModal(true)}
                className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-red-600 dark:hover:text-red-400 transition-colors p-1"
                title="รายงานข้อความ"
              >
                <Flag size={12} />
                <span className="font-mono tabular-nums">
                  รายงาน{reportCount > 0 ? ` (${reportCount})` : ''}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {showReportModal && (
        <ReportModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          targetType="thread"
          targetId={thread.id}
          targetTitle={thread.title}
          onReportSuccess={(newCount, hidden) => {
            setReportCount(newCount);
            if (hidden) setIsHidden(true);
          }}
        />
      )}

      {showEditModal && (
        <EditThreadModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          thread={thread}
          onThreadUpdated={handleThreadUpdated}
        />
      )}

      {showDeleteModal && (
        <DeleteThreadModal
          isOpen={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          thread={thread}
          onThreadDeleted={handleThreadDeleted}
        />
      )}

      {showVerifyModal && (
        <VerifyReferenceModal
          isOpen={showVerifyModal}
          onClose={() => setShowVerifyModal(false)}
          threadId={thread.id}
          threadTitle={thread.title}
          threadCategory={cleanCategory}
          sourceUrl={thread.source_url}
        />
      )}
    </article>
  );
}
