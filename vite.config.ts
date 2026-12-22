import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const rawBase = nodeEnv?.VITE_BASE ?? '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

/**
 * Rewrites root-relative /media/, /fonts/, and /audio/ URLs in built JS/CSS
 * bundles when deploying under a subpath (e.g. GitHub Pages /save-as-font/).
 */
function prefixPublicAssets(targetBase: string): Plugin {
  return {
    name: 'prefix-public-assets',
    apply: 'build',
    transformIndexHtml(html) {
      if (targetBase === '/') return html;
      return html.replace(/(href=["'])\/(media|fonts|audio)\//g, `$1${targetBase}$2/`);
    },
    generateBundle(_options, bundle) {
      if (targetBase === '/') return;
      const jsRe = /(["'`])\/(media|fonts|audio)\//g;
      const cssRe = /(url\(\s*["']?)\/(media|fonts|audio)\//g;
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk') {
          item.code = item.code.replace(jsRe, `$1${targetBase}$2/`);
        } else if (item.type === 'asset' && item.fileName.endsWith('.css')) {
          const css =
            typeof item.source === 'string'
              ? item.source
              : new TextDecoder().decode(item.source);
          item.source = css.replace(cssRe, `$1${targetBase}$2/`);
        }
      }
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), prefixPublicAssets(base)],
  server: {
    allowedHosts: true,
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        main: new URL('./index.html', import.meta.url).pathname,
        cover: new URL('./cover.html', import.meta.url).pathname,
      },
    },
  },
});
