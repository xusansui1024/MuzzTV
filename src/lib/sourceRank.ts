/**
 * 播放源排序权重（单一来源）
 * 统一供「自动优选播放源」与「换源列表排序」使用，避免两处口径不一致。
 *
 * 排序优先级：无广告 > 画质（4K/2K/1080p…）> 速度 > 延迟
 */

// 广告状态（2026-11-14 逐个源实播抽帧实测）
// 无广告：4 个时间点画面均无赌博广告
export const CLEAN_SOURCES = new Set([
  'ruyi', // 如意资源
  'dyttzy', // 电影天堂
  'bfzy', // 暴风资源
  'ffzy', // 非凡影视
  'feifan', // 非凡资源
  'ikun', // iKun资源
  'zuid', // 最大资源
  'bdzy', // 百度资源
  'maoyan', // 猫眼资源
  'lzizy1', // 量子资源2：与量子同 CDN，4 点抽帧无赌博水印
]);

// 含广告：画面烧录水印/跑马灯，或 m3u8 内插播广告分片
export const AD_SOURCES = new Set([
  'zy360', // 360资源：m3u8 断点处插 8 块独立广告
  'jinying', // 金鹰资源：50825.com 水印
  'jisu', // 极速资源：78067.com 水印
  'hongniu', // 红牛资源：50825.com 水印
  'hongniu3', // 红牛资源3：同上
  'hhzy', // 豪华资源：50825.com 水印
  'guangsu', // 光速资源：50825.com 水印
  'subo', // 速博资源：50825.com 水印
  'xinlang', // 新浪点播：同上
  'mdzy', // 魔都资源：开元棋牌跑马灯
  'modudm', // 魔都动漫：同上
  'piaoling', // 飘零资源：天地壹号跑马灯
  'uku', // U酷资源：开元 电子/彩票 跑马灯
  'iqiyi', // 奇异资源：大发财棋牌 824387.com 横幅
  'wujin', // 无尽资源：实为飘零同 CDN，天地壹号跑马灯
]);

/** 无广告程度：2=确认无广告，1=未知，0=确认有广告（越大越优先） */
export const adRank = (key?: string): number => {
  const k = key?.toString() || '';
  if (CLEAN_SOURCES.has(k)) return 2;
  if (AD_SOURCES.has(k)) return 0;
  return 1;
};

/** 广告状态文案 */
export const adLabel = (key?: string): string => {
  const r = adRank(key);
  return r === 2 ? '无广告' : r === 0 ? '含广告' : '广告未知';
};

/** 画质优先级：数值越大越优先 */
export const qualityRank = (quality?: string): number => {
  switch (quality) {
    case '4K':
      return 6;
    case '2K':
      return 5;
    case '1080p':
      return 4;
    case '720p':
      return 3;
    case '480p':
      return 2;
    case 'SD':
      return 1;
    default:
      return 0; // 未知/其他画质
  }
};

/** 解析测速文案为 KB/s，解析不到返回 -1 */
export const speedKBps = (speed?: string): number => {
  if (!speed) return -1;
  const m = speed.match(/([0-9.]+)\s*(KB|MB)\/s/i);
  if (!m) return -1;
  const v = parseFloat(m[1]);
  return m[2].toUpperCase() === 'MB' ? v * 1024 : v;
};
