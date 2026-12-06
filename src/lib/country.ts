/**
 * 地区判定（middleware 注入的 x-country cookie：CN=中国大陆）
 * 提供一个可直接调用的即时读取方法：某些逻辑（如自动优选播放源）
 * 在 useEffect 首次执行的闭包里拿不到 state 最新值，状态初值恒为 false，
 * 会导致大陆分支失效，因此需要按需实时读 cookie。
 */
export const isCNUserNow = (): boolean => {
  if (typeof document === 'undefined') return false;
  const m = document.cookie.match(/(?:^|;\s*)x-country=([^;]+)/);
  return m ? m[1] === 'CN' : false;
};
