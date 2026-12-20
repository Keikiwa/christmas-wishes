# 2026 · 圣诞节祝福（3D 玻璃水晶球互动贺卡）

基于 **Vite 6 + Three.js** 构建的纯前端 3D 玻璃水晶球互动圣诞贺卡网页，零后端依赖、零外部 CDN，支持服务器静态部署与离线单文件导出。

## 核心特性
- **一镜到底 3D 舞台**：3D 火漆封蜡信封开信 → 莲瓣圆台绽放 → 玻璃水晶球微缩童话世界（冷杉、小火车轨道、木屋灯火、极光、旋风飘雪、星愿灯许愿）。
- **2.5D 多层视差书房**：前景松枝、中景烛台怀表、远景壁炉书房与微光粒子。
- **互动与自定义**：360° 轨道拖拽/缩放、照片挂件零闪图金光翻牌、黑胶点歌台（4 首纯钢琴曲）、手工饰品工坊、URL 参数定制（`?to=...&from=...&year=...&theme=...`）及 `?edit=1` / `Ctrl+Shift+E` 本地定制面板。
- **双模式构建**：
  - `npm run build`：线上服务器部署模式（标准拆包 + content hash 强缓存 + 原生二进制 GLB）。
  - `npm run build:single`：离线单文件模式（将 JS/CSS/字体/模型内联生成 `preview.html`）。

## 快速开始

```bash
# 安装依赖
npm install

# 本地开发预览
npm run dev

# 线上服务器部署构建（输出至 dist/）
npm run build

# 离线单文件构建（输出至 dist/ 并同步根目录 preview.html）
npm run build:single

# 本地预览生产构建
npm run preview
```

## 圣诞冒险

展开贺卡后，点击「来信」和「装扮」之间的「游戏」选项卡，直接进入《这一枝还有位置》。游戏只在进入后加载，首次约 18 MB，需要 WebGL 2 和支持流式解压的浏览器。手机请横屏游玩。微信等浏览器锁定竖屏时，游戏会在页面内自动横向显示；若画面倒置，点「翻转」。左上角可返回水晶球。

引擎和资源以 768 KiB 分片下载。在 HTTPS 下，主线路失败或单片超过 3.5 秒时尝试 jsDelivr 备用线路，按 SHA-256 校验后使用。允许网站存储时可复用已缓存的分片。中断后点「继续加载」即可重试。

使用 Node.js 20 或更新版本。`npm run dev` 和 `npm run build` 会先执行 `scripts/fetch-game.mjs`，从 [GitHub Releases](https://github.com/Keikiwa/christmas-game-web/releases) 下载指定版本、验证 SHA-256 并解压到 `public/game/`。首次需要联网，后续复用 `node_modules/.cache/` 中校验通过的压缩包。升级或回滚时同步修改脚本里的 `version` 和 `sha256`。离线单文件模式不包含游戏。

## 服务器部署（Nginx 示例）

将 `npm run build` 生成的 `dist/` 上传至服务器目录（如 `/var/www/christmas`），支持挂在根路径或任意子路径（已配置 `base: './'`）：

```nginx
location /christmas/ {
    alias /var/www/christmas/;
    index index.html;
    gzip on;
    gzip_types text/html application/javascript text/css model/gltf-binary;

    location ~* \.(js|css|glb|webp|woff2|mp3|bin)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}
```

## 目录与协作说明
- 详细模块职责见 [项目地图.md](./项目地图.md)。
- 配置单一数据源位于 `src/config/cardConfig.js`，UI/媒体/3D 场景之间通过 `src/core/EventBus.js` 解耦，便于后续与其他互动小游戏或合集站点整合。
