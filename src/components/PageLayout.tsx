'use client';

import { usePathname } from 'next/navigation';

import { BackButton } from './BackButton';
import IpBadge from './IpBadge';
import MobileBottomNav from './MobileBottomNav';
import MobileHeader from './MobileHeader';
import Sidebar from './Sidebar';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

interface PageLayoutProps {
  children: React.ReactNode;
  activePath?: string;
}

const PageLayout = ({ children, activePath = '/' }: PageLayoutProps) => {
  const pathname = usePathname();
  return (
    <div className='w-full min-h-screen'>
      {/* 移动端头部 */}
      <MobileHeader showBackButton={['/play'].includes(activePath)} />

      {/* 主要布局容器 */}
      <div
        data-layout-grid='1'
        className='flex md:grid md:grid-cols-[auto_1fr] w-full min-h-screen md:min-h-auto'
      >
        {/* 侧边栏 - 桌面端显示，移动端隐藏 */}
        <div data-desktop-only='1' className='hidden md:block'>
          <Sidebar activePath={activePath} />
        </div>

        {/* 主内容区域 */}
        <div className='relative min-w-0 flex-1 transition-all duration-300'>
          {/* 桌面端左上角返回按钮 */}
          {['/play'].includes(activePath) && (
            <div
              data-desktop-only='1'
              className='absolute top-3 left-1 z-20 hidden md:flex'
            >
              <BackButton />
            </div>
          )}

          {/* 桌面端顶部按钮（下载入口已移到侧边栏综艺下方） */}
          <div
            data-tv-skip='1'
            data-desktop-only='1'
            className='absolute top-2 right-4 z-20 hidden md:flex items-center gap-2'
          >
            <ThemeToggle />
            <UserMenu />
          </div>

          {/* 主内容 */}
          <main
            className='flex-1 md:min-h-0 mb-14 md:mb-0'
            style={{
              paddingBottom: 'calc(3.5rem + env(safe-area-inset-bottom))',
            }}
          >
            {/* 按路由重挂：切换页面时播放淡入+轻上移入场动画 */}
            <div key={pathname} className='page-enter'>
              {children}
            </div>
          </main>
          <IpBadge />
        </div>
      </div>

      {/* 移动端下载入口已移入 MobileHeader 右上角按钮组 */}

      {/* 移动端底部导航 */}
      <div data-mobile-only='1' className='md:hidden'>
        <MobileBottomNav activePath={activePath} />
      </div>
    </div>
  );
};

export default PageLayout;
