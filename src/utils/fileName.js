// Име на профил за вмъкване в име на файл (одит 2026-10, 5-24): забранените знаци стават „-“, контролните
// знаци — интервал, повторените интервали се събират, интервалите и точките в двата края се махат, дължината е
// до MAX_PROFILE_NAME знака (без да се късат емоджита)
const MAX_PROFILE_NAME = 60;

export const sanitizeFileName = (name, maxLength = MAX_PROFILE_NAME) => {
  const clean = String(name ?? "")
    .replace(/\p{Cc}/gu, " ")
    .replace(/[/\\:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "");
  return Array.from(clean).slice(0, maxLength).join("").replace(/[\s.]+$/g, "");
};

// "_<име>" за името на файла или "" — когато профилът няма име или от него не остава нищо
export const profileFileSuffix = (profileName) => {
  const clean = sanitizeFileName(profileName);
  return clean ? `_${clean}` : "";
};
