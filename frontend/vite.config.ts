import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.WEB_PORT || 5173),
    strictPort: true,
    // API_URL permite que os testes ponta a ponta usem uma API separada
    proxy: { "/api": process.env.API_URL || "http://localhost:3333" },
  },
});
