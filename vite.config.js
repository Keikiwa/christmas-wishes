import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * 构建后同步运行时静态资源（2.5D WebP 图层、钢琴 MP3、用户照片）至 dist/assets；
 * 仅在离线单文件模式（--mode single）下同步覆盖根目录 preview.html。
 */
function syncRuntimeAssetsPlugin(isSingleFile) {
  return {
    name: 'sync-runtime-assets',
    closeBundle() {
      if (isSingleFile) {
        const builtPath = path.resolve(__dirname, 'dist/index.html');
        const previewPath = path.resolve(__dirname, 'preview.html');
        if (fs.existsSync(builtPath)) {
          fs.copyFileSync(builtPath, previewPath);
        }
        copyDirRecursive(path.resolve(__dirname, 'assets/layers'), path.resolve(__dirname, 'dist/assets/layers'));
      }
      copyDirRecursive(path.resolve(__dirname, 'assets/audio'), path.resolve(__dirname, 'dist/assets/audio'));
      copyDirRecursive(path.resolve(__dirname, 'assets/photos'), path.resolve(__dirname, 'dist/assets/photos'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const isSingleFile = mode === 'single';

  return {
    base: './',
    publicDir: isSingleFile ? false : 'public',
    assetsInclude: ['**/*.glb'],
    plugins: [
      ...(isSingleFile ? [viteSingleFile()] : []),
      syncRuntimeAssetsPlugin(isSingleFile),
    ],
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      chunkSizeWarningLimit: 700,
      assetsInlineLimit: isSingleFile ? 100000000 : 4096,
      cssCodeSplit: !isSingleFile,
      rollupOptions: {
        input: 'index.html',
        output: isSingleFile
          ? {
              inlineDynamicImports: true,
            }
          : {
              manualChunks(id) {
                if (id.includes('node_modules/three')) return 'three-vendor';
                if (id.includes('node_modules/meshoptimizer')) return 'meshopt-vendor';
              },
            },
      },
    },
  };
});
