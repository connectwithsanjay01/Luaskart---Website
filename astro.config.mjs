import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// SITE_URL is set in the hosting dashboard once the domain is confirmed.
// CF_PAGES_URL is provided by Cloudflare Pages for every deployment.
const site = process.env.SITE_URL || process.env.CF_PAGES_URL || 'http://localhost:4321';

export default defineConfig({
  site,
  integrations: [react(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
    build: { chunkSizeWarningLimit: 900 },
    server: { watch: { ignored: ['**/LuasKart - 3D Designs/**', '**/Resources/**'] } },
  },
});
