// Показва се в панела „Данни“ на мястото на раздела „Облак“, когато в тази версия на
// приложението липсват настройките за връзка със Supabase (`.env`) — одит 2026-10, 7-11.
// Втората част е написана така, че да може да се даде като задача на Claude (или на човека, който
// поддържа приложението); `select-all` я маркира с едно докосване, за да се копира лесно.
const CloudNotConfiguredNotice = () => (
  <div className="border-t border-gray-200 pt-2 mt-1">
    <p className="text-xs font-semibold text-gray-400 mb-2 px-1">☁️ Облак</p>
    <div className="bg-orange-50 border border-orange-200 rounded-xl px-3 py-2 space-y-2" role="status">
      <p className="text-xs text-orange-700 font-semibold">
        Облакът не е включен в тази версия на приложението.
      </p>
      <p className="text-xs text-orange-700">
        За да го включите, дайте това съобщение като задача на човека, който поддържа приложението (или на Claude):
      </p>
      <p className="text-xs text-gray-700 bg-white border border-orange-100 rounded-lg px-2 py-2 select-all break-words">
        Облакът в това приложение работи през Supabase. Настройките за връзка с него липсват в
        тази версия: в основната папка на проекта няма файл „.env“ с двата реда „VITE_SUPABASE_URL=&lt;адрес на
        Supabase проекта&gt;“ и „VITE_SUPABASE_ANON_KEY=&lt;публичният (anon) ключ на проекта&gt;“ или
        стойностите им са празни или невалидни. Добавете ги (ако приложението се публикува във Vercel — като
        Environment Variables в настройките на проекта там, с точно тези две имена), построете приложението наново
        („npm run build“) и го публикувайте (във Vercel — нов deploy). Стойностите се вграждат в приложението при
        построяването, затова без ново публикуване нищо не се променя.
      </p>
    </div>
  </div>
);

export default CloudNotConfiguredNotice;
