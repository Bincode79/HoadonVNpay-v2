import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(() => {
  const plugins = [react()];

  return {
    base: "/",
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true as const,
      hmr: false,
    },
    plugins,
    assetsInclude: ["**/*.PNG", "**/*.png", "**/*.jpg", "**/*.jpeg", "**/*.gif", "**/*.svg"],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
