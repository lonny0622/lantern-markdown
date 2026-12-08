import type { DesktopHost, Theme } from '../contract';

export function createBrowserHost(): DesktopHost {
  // 浏览器预览用内存保存外观，便于独立运行。
  let theme: Theme = 'system';
  return {
    appearance: {
      async getTheme() {
        return theme;
      },
      async setTheme(next) {
        theme = next;
      },
    },
    async showWorkspace() {},
  };
}
