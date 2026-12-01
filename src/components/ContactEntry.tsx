'use client';

import { MessageCircle, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ContactEntryProps {
  /**
   * sidebar=桌面侧边栏底部（悬停弹出卡片），
   * floating=手机/平板顶栏图标按钮（点击弹出面板）。
   */
  variant?: 'sidebar' | 'floating';
  /** 侧边栏折叠时只显示图标 */
  compact?: boolean;
}

const CONTACT_EMAIL = '939179953@qq.com';

/** 二维码 + 邮箱内容（侧边栏卡片与移动端面板共用，上下排列互不遮挡） */
const ContactBody = ({ showTitle = true }: { showTitle?: boolean }) => (
  <>
    {showTitle && (
      <div className='text-sm font-medium text-gray-900 dark:text-gray-100 text-center'>
        意见反馈
      </div>
    )}

    <div className='mt-3 flex justify-center'>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src='/contact-line.webp'
        alt='LINE 二维码'
        className='w-[120px] h-[120px] md:w-[150px] md:h-[150px] object-contain rounded-lg ring-1 ring-black/5 dark:ring-white/10'
      />
    </div>
    <div className='mt-2 text-center text-[11px] text-gray-400'>
      扫码加 LINE 反馈问题
    </div>

    <div className='mt-3 pt-3 border-t border-gray-100 dark:border-white/10 flex flex-col items-center gap-1'>
      <span className='text-[11px] text-gray-400'>邮箱联系</span>
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className='text-xs text-blue-600 dark:text-blue-400 break-all hover:underline'
      >
        {CONTACT_EMAIL}
      </a>
    </div>
  </>
);

const ContactEntry = ({
  variant = 'sidebar',
  compact = false,
}: ContactEntryProps) => {
  const [hovered, setHovered] = useState(false);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  // 鼠标离开后延迟收起悬停卡片，留出移动到卡片里看二维码/邮箱的时间
  const closeTimer = useRef<number | null>(null);
  const hoverIn = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setHovered(true);
  };
  const hoverOut = () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setHovered(false);
    }, 1200);
  };

  useEffect(() => {
    setMounted(true);
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  // 移动端顶栏图标按钮：点击弹出面板（和下载入口的抽屉行为一致）
  if (variant === 'floating') {
    const sheet =
      mounted &&
      open &&
      createPortal(
        <div className='fixed inset-0 z-[60] flex items-end justify-center pb-14 md:items-center md:pb-0'>
          <div
            className='overlay-fade absolute inset-0 bg-black/50'
            onClick={() => setOpen(false)}
          />
          <div className='relative w-full md:w-[340px] max-h-[88vh] overflow-y-auto bg-white/90 dark:bg-gray-900/90 backdrop-blur-2xl rounded-t-2xl md:rounded-2xl shadow-2xl border border-white/50 dark:border-white/10 animate-[slideUp_180ms_ease-out]'>
            <div className='flex items-start justify-between px-5 pt-5 pb-3'>
              <div>
                <h2 className='text-lg font-semibold text-gray-900 dark:text-gray-100'>
                  意见联系
                </h2>
                <p className='text-xs text-gray-500 dark:text-gray-400 mt-1'>
                  有问题或建议，扫码或发邮件都行
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className='p-1.5 -mt-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 dark:hover:text-gray-300'
                aria-label='关闭'
              >
                <X className='w-5 h-5' />
              </button>
            </div>
            <div className='px-5 pb-5'>
              <ContactBody showTitle={false} />
            </div>
          </div>
        </div>,
        document.body
      );

    return (
      <>
        <button
          onClick={() => setOpen(true)}
          className='w-10 h-10 p-2 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-100/50 dark:text-blue-400 dark:hover:bg-blue-700/50 transition-colors'
          title='意见联系'
          aria-label='意见联系'
        >
          <MessageCircle className='w-full h-full' />
        </button>
        {sheet}
      </>
    );
  }

  // 桌面侧边栏：悬停卡片出现在按钮正上方
  return (
    <div
      className='relative'
      data-tv-hide='1'
      onMouseEnter={hoverIn}
      onMouseLeave={hoverOut}
    >
      <div
        className={`absolute bottom-full z-40 mb-2 origin-bottom-left transition-all duration-200 ease-out ${
          hovered
            ? 'opacity-100 translate-y-0 scale-100'
            : 'pointer-events-none opacity-0 translate-y-2 scale-[0.98]'
        } ${
          compact ? 'left-0 w-[200px]' : 'left-1/2 w-[220px] -translate-x-1/2'
        }`}
      >
        <div className='w-full rounded-2xl p-4 border border-white/60 dark:border-white/10 bg-white/70 dark:bg-gray-900/75 backdrop-blur-2xl shadow-[0_16px_48px_-16px_rgba(0,0,0,0.3)]'>
          <ContactBody />
        </div>
      </div>

      <button
        title='意见联系'
        aria-label='意见联系'
        className={`group inline-flex items-center justify-center gap-2 rounded-lg border border-blue-500/70 bg-blue-50/40 px-4 py-2 text-sm text-blue-600 transition-colors duration-200 min-h-[40px] hover:border-blue-600 hover:bg-blue-500/10 hover:text-blue-700 dark:border-blue-400/50 dark:bg-blue-400/10 dark:text-blue-400 dark:hover:border-blue-400 dark:hover:bg-blue-400/15 dark:hover:text-blue-300 ${
          compact ? 'w-full px-2' : ''
        }`}
      >
        <div className='w-4 h-4 flex items-center justify-center'>
          <MessageCircle className='h-4 w-4 text-blue-600 group-hover:text-blue-700 dark:text-blue-400 dark:group-hover:text-blue-300' />
        </div>
        {!compact && <span className='whitespace-nowrap'>意见联系</span>}
      </button>
    </div>
  );
};

export default ContactEntry;
