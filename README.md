# 方寸魔方

支持触屏和鼠标的三阶魔方模拟器，包含计时挑战、本机排行榜、层先法提示与步骤练习。

[在线游玩](https://dubiang.github.io/3x3-Mofang/)

使用 Node.js 24 和 pnpm 安装依赖并启动：

```sh
pnpm install --frozen-lockfile
pnpm dev
```

运行 `pnpm test` 和 `pnpm exec tsc` 检查代码。GitHub Pages 从 main 分支的 docs 目录发布。更新页面时运行 `pnpm exec vite build --outDir docs`，再提交构建产物。

## 安装和离线游玩

iPhone 用 Safari 的共享菜单添加到主屏幕，并打开「作为网页 App 打开」。Android 用 Chrome 菜单中的「添加到主屏幕」安装。第一次从图标启动时请保持联网，直到设置中显示「已可离线游玩」。

应用在打开、回到前台和恢复联网时检查更新。在应用内选择「更新」将重新加载并结束当前局。「稍后」保留原版本。发布时请一并提交 docs/release.json 与全部构建文件。开发服务器不启用离线缓存。使用本机 Chrome 运行 `node tests/pwa.cjs` 可模拟离线与升级。

成绩仅保存在当前浏览器。点击打乱并等待结束，全程不使用提示、撤销或重做，独立还原即可上榜。
