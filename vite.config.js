import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // works at a domain root or in any subfolder of your server
  plugins: [react()],
  server: { host: true },
});
