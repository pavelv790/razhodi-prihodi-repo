import { defineConfig } from "vitest/config";

// Тестовете (папка tests/) проверяват чистите функции от src/utils — без браузър, без IndexedDB.
// Отделен файл от vite.config.js: тестовете не зареждат PWA и Tailwind, а build-ът не се променя.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
  },
});
