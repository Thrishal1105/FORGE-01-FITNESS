import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'forge-deployment-metadata',
    transformIndexHtml(html) {
      const configured = process.env.VITE_SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
      if (!configured) return html;
      let origin;
      try {
        const url = new URL(configured.includes('://') ? configured : 'https://' + configured);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return html;
        origin = url.origin;
      } catch { return html; }
      return html.replaceAll('https://forge-01-fitness.example', origin);
    },
  }],
});
