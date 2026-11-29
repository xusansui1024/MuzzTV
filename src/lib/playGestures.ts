/**
 * 手机全屏播放手势（模仿腾讯视频 / 芒果 TV）：
 * - 屏幕右半边上下滑动 → 调音量
 * - 屏幕左半边上下滑动 → 调亮度（用 CSS brightness 滤镜模拟，网页拿不到系统亮度）
 * - 只在全屏状态下生效，非全屏时完全不拦截触摸，不影响正常的点按、双击暂停
 * 横向滑动仍然交给 ArtPlayer 自己的快进快退手势。
 */

type ArtPlayerLike = {
  template: { $player: HTMLElement; $container: HTMLElement };
  video: HTMLVideoElement;
  width: number;
  height: number;
  isLock?: boolean;
  fullscreen?: boolean;
  fullscreenWeb?: boolean;
  volume: number;
  notice?: { show: string };
};

const MIN_BRIGHTNESS = 0.15;
const STEP_RATIO = 1; // 从底部滑到顶部大致改变 100%
const SHOW_MS = 700;

const VOLUME_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a9 9 0 0 1 0 12"/></svg>';
const BRIGHT_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

const noop = () => {
  /* 不需要清理 */
};

export function attachPlayGestures(art: ArtPlayerLike): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return noop;
  }
  const isTouchDevice =
    (navigator.maxTouchPoints || 0) > 0 ||
    window.matchMedia('(pointer: coarse)').matches;
  if (!isTouchDevice) return noop;

  const container = art.template?.$player || art.template?.$container;
  if (!container) return noop;

  // —— HUD：屏幕中央的小浮层，和腾讯那种「音量 62%」提示一个意思
  const hud = document.createElement('div');
  hud.className = 'mg-gesture-hud';
  hud.innerHTML = `
    <div class="mg-gesture-hud-icon">${VOLUME_ICON}</div>
    <div class="mg-gesture-hud-bar"><span></span></div>
    <div class="mg-gesture-hud-text">音量</div>
  `;
  Object.assign(hud.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    transform: 'translate(-50%, -50%) scale(0.96)',
    minWidth: '132px',
    padding: '14px 18px 12px',
    borderRadius: '14px',
    background: 'rgba(15, 15, 18, 0.62)',
    color: '#fff',
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
    fontSize: '14px',
    lineHeight: '1.2',
    textAlign: 'center',
    zIndex: '9000',
    pointerEvents: 'none',
    opacity: '0',
    visibility: 'hidden',
    transition: 'opacity 160ms ease, transform 160ms ease',
    backdropFilter: 'blur(6px)',
    WebkitBackdropFilter: 'blur(6px)',
  } as Partial<CSSStyleDeclaration>);

  const iconEl = hud.querySelector('.mg-gesture-hud-icon') as HTMLElement;
  const barFill = hud.querySelector('.mg-gesture-hud-bar span') as HTMLElement;
  const textEl = hud.querySelector('.mg-gesture-hud-text') as HTMLElement;
  Object.assign(iconEl.style, {
    display: 'flex',
    justifyContent: 'center',
    marginBottom: '8px',
  } as Partial<CSSStyleDeclaration>);
  Object.assign(
    (hud.querySelector('.mg-gesture-hud-bar') as HTMLElement).style,
    {
      width: '96px',
      height: '4px',
      borderRadius: '999px',
      background: 'rgba(255,255,255,0.28)',
      overflow: 'hidden',
      margin: '0 auto 8px',
    } as Partial<CSSStyleDeclaration>
  );
  Object.assign(barFill.style, {
    display: 'block',
    height: '100%',
    width: '0%',
    borderRadius: '999px',
    background: '#ffffff',
    transition: 'width 80ms linear',
  } as Partial<CSSStyleDeclaration>);

  container.appendChild(hud);

  let startX = 0;
  let startY = 0;
  let startVolume = art.volume ?? 0.7;
  let startBrightness = 1;
  let mode: 'volume' | 'light' | null = null;
  let tracking = false;
  let hideTimer = 0;

  const isFullscreen = () =>
    Boolean(
      art.fullscreen ||
        art.fullscreenWeb ||
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element })
          .webkitFullscreenElement
    );

  const showHud = (kind: 'volume' | 'light', percent: number) => {
    iconEl.innerHTML = kind === 'volume' ? VOLUME_ICON : BRIGHT_ICON;
    textEl.textContent = `${kind === 'volume' ? '音量' : '亮度'} ${percent}%`;
    barFill.style.width = `${percent}%`;
    hud.style.opacity = '1';
    hud.style.visibility = 'visible';
    hud.style.transform = 'translate(-50%, -50%) scale(1)';
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      hud.style.opacity = '0';
      hud.style.transform = 'translate(-50%, -50%) scale(0.96)';
      hideTimer = window.setTimeout(() => {
        hud.style.visibility = 'hidden';
      }, 200);
    }, SHOW_MS);
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    if (!isFullscreen() || art.isLock) return;
    // 从控制条上开始的手势不算（避免和音量条、进度条冲突）
    const target = e.target as HTMLElement | null;
    if (target?.closest('.art-bottom, .art-controls, .art-progress')) return;
    const t = e.touches[0];
    startX = t.clientX;
    startY = t.clientY;
    startVolume = art.volume ?? 0.7;
    mode = null;
  };

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    if (!isFullscreen() || art.isLock) return;
    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    const rect = container.getBoundingClientRect();
    if (!rect.height) return;

    if (!mode) {
      if (Math.abs(dy) < 14 || Math.abs(dy) < Math.abs(dx) * 1.4) return;
      mode = startX < rect.left + rect.width / 2 ? 'light' : 'volume';
      tracking = true;
      startBrightness =
        Number(
          (art.video.style.filter.match(/brightness\(([\d.]+)\)/) || [])[1]
        ) || 1;
    }
    if (!tracking) return;

    // 拦截事件：不再交给 ArtPlayer 的滑动手势，也阻止浏览器下拉刷新
    e.preventDefault();
    e.stopPropagation();

    const delta = (-dy / rect.height) * STEP_RATIO;
    if (mode === 'volume') {
      const next = clamp(startVolume + delta, 0, 1);
      art.volume = next;
      // 关掉 Artplayer 自带的左上角「音量: xx」提示，只留我们的居中 HUD
      if (art.notice) art.notice.show = '';
      showHud('volume', Math.round(next * 100));
    } else {
      const next = clamp(startBrightness + delta, MIN_BRIGHTNESS, 1);
      art.video.style.filter = next >= 1 ? '' : `brightness(${next})`;
      showHud('light', Math.round(next * 100));
    }
  };

  const onTouchEnd = () => {
    if (!tracking) return;
    tracking = false;
    mode = null;
  };

  container.addEventListener('touchstart', onTouchStart, {
    passive: true,
    capture: true,
  });
  container.addEventListener('touchmove', onTouchMove, {
    passive: false,
    capture: true,
  });
  container.addEventListener('touchend', onTouchEnd, true);
  container.addEventListener('touchcancel', onTouchEnd, true);

  return () => {
    window.clearTimeout(hideTimer);
    container.removeEventListener('touchstart', onTouchStart, true);
    container.removeEventListener('touchmove', onTouchMove, true);
    container.removeEventListener('touchend', onTouchEnd, true);
    container.removeEventListener('touchcancel', onTouchEnd, true);
    hud.remove();
    if (art.video) art.video.style.filter = '';
  };
}
