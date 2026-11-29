import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const projectRoot = dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const frontendEnv = loadEnv(mode, projectRoot, "");
  const backendEnv = loadEnv(mode, resolve(projectRoot, "../Backend"), "");
  const apiTarget =
    frontendEnv.VITE_API_PROXY_TARGET ||
    `http://localhost:${backendEnv.PORT || "5000"}`;
  const routingTarget = frontendEnv.VITE_ROUTING_API_URL || "http://localhost:5002";
  const routingTargetUrl = new URL(routingTarget);
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(routingTargetUrl.hostname) ||
    !["http:", "https:"].includes(routingTargetUrl.protocol) ||
    routingTargetUrl.username ||
    routingTargetUrl.password
  ) {
    throw new Error("VITE_ROUTING_API_URL must point to a local routing server.");
  }
  if (routingTargetUrl.origin === new URL(apiTarget).origin) {
    throw new Error(
      "VITE_ROUTING_API_URL cannot use the Bisita API port. Run the local router on a separate port, such as 5002."
    );
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      watch: { ignored: ["**/.tsupgrader/**"] },
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
        "/routing": {
          target: routingTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/routing/, ""),
        },
      },
    },
  };
});
