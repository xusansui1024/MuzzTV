/**
 * 设备形态判定：电视 / 手持设备（手机、平板）/ 普通桌面。
 *
 * 判定顺序：
 * 1. `?tv=0` / `?notv`：明确关闭电视模式；
 * 2. 电视 UA（Android TV / Google TV / Tizen / webOS / 盒子等）：电视布局；
 * 3. 多点触控（maxTouchPoints > 1）：手机或平板，一律不走电视布局，
 *    不论屏宽多少、也不论 APK 启动地址是否带了 `?tv`；
 * 4. 兜底：URL 带 `?tv` 视为强制电视模式（调试/老盒子用）。
 */

const TV_UA =
  /Android TV|AFTS|GoogleTV|SMART-TV|Tizen|Web0S|webOS|Xbox|PLAYSTATION/i;

export function isHandheld(): boolean {
  if (typeof navigator === 'undefined') return false;
  if ((navigator.maxTouchPoints || 0) <= 1) return false;
  const ua = navigator.userAgent || '';
  // 触屏笔记本 / Surface / 触屏 Chromebook 属于桌面设备，不能套手机版面。
  // 注意：iPadOS 的 Safari 默认 UA 是 Macintosh，但 iPad 有触控屏，Mac 笔记本没有触屏，
  // 所以这里不再把 Macintosh 算作桌面 OS，让 iPad 走手机/平板版面。
  const desktopOs =
    /Windows NT|X11|CrOS/i.test(ua) && !/Mobile|Tablet|Android/i.test(ua);
  return !desktopOs;
}

export function isTVLayout(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tv') === '0' || params.has('notv')) return false;

    const ua = navigator.userAgent || '';
    if (TV_UA.test(ua) || /(^|;\s*)TV;/i.test(ua)) return true;

    if (isHandheld()) return false;

    return params.has('tv');
  } catch {
    return false;
  }
}
