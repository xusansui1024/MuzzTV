'use client';

import { useEffect, useState } from 'react';

interface AnnouncementProps {
  announcement: string | null | undefined;
}

// 「今日不再显示」：从点击时刻起 24 小时内不再弹出
const SNOOZE_UNTIL_KEY = 'announcementSnoozeUntil';
const SNOOZE_TEXT_KEY = 'announcementSnoozeText';
const SNOOZE_MS = 24 * 60 * 60 * 1000;

export default function Announcement({ announcement }: AnnouncementProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (!announcement || announcement.trim() === '') return;

    try {
      // 公告文案变了就重新弹，旧的「24 小时免打扰」不继续生效
      const snoozeText = localStorage.getItem(SNOOZE_TEXT_KEY);
      const snoozeUntil = Number(localStorage.getItem(SNOOZE_UNTIL_KEY) || 0);
      if (snoozeText === announcement && snoozeUntil > Date.now()) {
        setIsVisible(false);
        return;
      }
    } catch {
      // 隐私模式下 localStorage 不可用，按「每次都弹」处理
    }

    setIsVisible(true);
  }, [announcement]);

  // 「今日不再显示」：记录 24 小时免打扰
  const handleSnooze = () => {
    try {
      localStorage.setItem(SNOOZE_TEXT_KEY, announcement || '');
      localStorage.setItem(SNOOZE_UNTIL_KEY, String(Date.now() + SNOOZE_MS));
    } catch {
      // ignore
    }
    setIsVisible(false);
  };

  // 「确定」：不做任何持久化，下次打开页面继续弹
  const handleConfirm = () => {
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 9999,
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          padding: '24px',
          borderRadius: '12px',
          maxWidth: '400px',
          width: '90%',
          boxShadow:
            '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
        }}
      >
        <div style={{ marginBottom: '20px' }}>
          <h2
            style={{
              fontSize: '20px',
              fontWeight: 'bold',
              color: '#1f2937',
              margin: 0,
            }}
          >
            🎬✨小徐影院公告✨🎬
          </h2>
          <div
            style={{
              height: '2px',
              width: '32px',
              backgroundColor: '#1da055',
              marginTop: '8px',
            }}
          ></div>
        </div>
        <div
          style={{
            backgroundColor: '#f0fdf4',
            borderLeft: '4px solid #1da055',
            padding: '16px',
            borderRadius: '0 8px 8px 0',
            marginBottom: '24px',
          }}
        >
          <p
            style={{
              margin: 0,
              color: '#4b5563',
              fontSize: '16px',
              lineHeight: '1.6',
            }}
          >
            {announcement}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={handleSnooze}
            style={{
              flex: '1 1 0',
              padding: '12px 8px',
              backgroundColor: '#ffffff',
              color: '#4b5563',
              border: '1px solid #d1d5db',
              borderRadius: '8px',
              fontSize: '15px',
              fontWeight: '500',
              cursor: 'pointer',
              transition: 'background-color 0.2s, border-color 0.2s',
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.backgroundColor = '#f3f4f6';
              e.currentTarget.style.borderColor = '#9ca3af';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.backgroundColor = '#ffffff';
              e.currentTarget.style.borderColor = '#d1d5db';
            }}
          >
            今日不再显示
          </button>
          <button
            onClick={handleConfirm}
            style={{
              flex: '1 1 0',
              padding: '12px 8px',
              backgroundColor: '#1da055',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '15px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'background-color 0.2s',
            }}
            onMouseOver={(e) =>
              (e.currentTarget.style.backgroundColor = '#168846')
            }
            onMouseOut={(e) =>
              (e.currentTarget.style.backgroundColor = '#1da055')
            }
          >
            确定
          </button>
        </div>
      </div>
    </div>
  );
}
