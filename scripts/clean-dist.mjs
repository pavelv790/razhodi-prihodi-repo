// Изчиства папката dist преди построяване (npm „prebuild“) — одит 2026-10, 6-19б.
// Без това старите файлове остават и service worker ги кешира всичките (на този компютър — ~190 MB вместо 2,5 MB).
// Нарочно е ръчно обхождане, а не fs.rmSync(…, { recursive: true }): в Node 24.11 той мълчаливо не
// изтрива нищо, когато пътят на проекта съдържа кирилица (а така е и emptyOutDir на Vite — „Апликация Разходи-Приходи“).
import fs from "node:fs";

const removeDir = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) removeDir(path);
    else fs.unlinkSync(path);
  }
  fs.rmdirSync(dir);
};

if (fs.existsSync("dist")) removeDir("dist");
