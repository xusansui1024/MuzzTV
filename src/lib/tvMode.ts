/**
 * 是否进入电视端布局（大屏焦点导航 + 遥控器返回确认）。
 *
 * 判定顺序：
 * 1. `?tv=0` / `?notv`：明确关闭；
 * 2. 手持设备（多点触控 + 窄边 < 900px）：一律按手机/平板布局，
 *    即使 APK 的启动地址带了 `?tv`、或 UA 里带 TV 字样也不进电视模式；
 * 3. 电视 UA（Android TV / Google TV / Tizen / webOS / 盒子等）；
 * 4. 兜底：URL 带 `?tv` 视为强制电视模式（调试/老盒子用）。
 */
export function isTVLayout(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tv') === '0' || params.has('notv')) return false;

    const touchPoints = navigator.maxTouchPoints || 0;
    const minSide = Math.min(
      window.screen?.width || 0,
      window.screen?.height || 0
    );
    const handheld = touchPoints > 1 && minSide > 0 && minSide < 900;
    if (handheld) return false;

    const ua = navigator.userAgent || '';
    const tvUa =
      /Android TV|AFTS|GoogleTV|SMART-TV|Tizen|Web0S|webOS|Xbox|PLAYSTATION/i.test(
        ua
      ) || /(^|;\s*)TV;/i.test(ua);
    if (tvUa) return true;

    return params.has('tv');
  } catch {
    return false;
  }
}
