# 方寸魔方

支持触屏和鼠标的三阶魔方模拟器，包含计时挑战、本机排行榜、层先法提示与步骤练习。

[在线游玩](https://dubiang.github.io/3x3-Mofang/)

使用 Node.js 24 和 pnpm 安装依赖并启动：

```sh
pnpm install --frozen-lockfile
pnpm dev
```

运行 `pnpm test` 和 `pnpm exec tsc` 检查代码。GitHub Pages 从 main 分支的 docs 目录发布。更新页面时运行 `pnpm exec vite build --outDir docs`，重新创建空文件 `docs/.nojekyll`，再提交构建产物。

成绩仅保存在当前浏览器。点击打乱并等待结束，全程不使用提示、撤销或重做，独立还原即可上榜。
