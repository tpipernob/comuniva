import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite';

function extractHttpOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.origin : null;
  } catch {
    return null;
  }
}

function preconnectOriginsPlugin(urls: Array<string | undefined>): Plugin {
  const origins = Array.from(
    new Set(urls.map(extractHttpOrigin).filter((origin): origin is string => origin !== null)),
  );

  return {
    name: 'comuniva-preconnect-origins',
    transformIndexHtml(): HtmlTagDescriptor[] {
      return origins.map((origin) => ({
        tag: 'link',
        attrs: {
          rel: 'preconnect',
          href: origin,
          crossorigin: '',
        },
        injectTo: 'head',
      }));
    },
  };
}

function resolvePublicOrigin(env: Record<string, string>): string | null {
  const candidates = [
    env.VITE_PUBLIC_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ];
  for (const candidate of candidates) {
    const origin = extractHttpOrigin(candidate);
    if (origin) {
      return origin;
    }
  }
  return null;
}

function absoluteOgImagePlugin(publicOrigin: string | null): Plugin {
  return {
    name: 'comuniva-absolute-og-image',
    transformIndexHtml(html) {
      if (!publicOrigin) {
        return html;
      }
      return html.replaceAll('content="/og-image.png"', `content="${publicOrigin}/og-image.png"`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const publicOrigin = resolvePublicOrigin(env);

  return {
    plugins: [
      react(),
      tailwindcss(),
      preconnectOriginsPlugin([env.VITE_API_URL, env.VITE_SUPABASE_URL]),
      absoluteOgImagePlugin(publicOrigin),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (
                id.includes('/react/') ||
                id.includes('/react-dom/') ||
                id.includes('/react-router')
              ) {
                return 'react-vendor';
              }
              if (id.includes('/@supabase/')) {
                return 'supabase-vendor';
              }
              if (id.includes('/@tanstack/')) {
                return 'query-vendor';
              }
            }
            return undefined;
          },
        },
      },
    },
  };
});
