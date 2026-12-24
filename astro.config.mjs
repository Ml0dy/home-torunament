// @ts-check
import { defineConfig, envField } from "astro/config";

import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import cloudflare from "@astrojs/cloudflare";

// Component preview at /dev/ui. It lives outside src/pages and is added only for "astro dev", so it never reaches production.
/** @type {import("astro").AstroIntegration} */
const devPreview = {
  name: "dev-preview",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev") injectRoute({ pattern: "/dev/ui", entrypoint: "./src/dev/ui.astro" });
    },
  },
};

// https://astro.build/config
export default defineConfig({
  output: "server",
  integrations: [react(), sitemap(), devPreview],
  vite: {
    plugins: [tailwindcss()],
  },
  // Sessions and image optimization are unused; disabling them avoids provisioning KV and Images bindings on deploy.
  session: false,
  adapter: cloudflare({ imageService: "passthrough" }),
  env: {
    schema: {
      SUPABASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
      SUPABASE_KEY: envField.string({ context: "server", access: "secret", optional: true }),
    },
  },
});
