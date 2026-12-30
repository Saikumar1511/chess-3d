export const themes = {
  Forest: { light: "#e3c797", dark: "#38655e" },
  Walnut: { light: "#eed7b5", dark: "#885535" },
  Glacier: { light: "#d4e6ed", dark: "#416082" },
  Amethyst: { light: "#ead9ed", dark: "#70517b" },
};

export type Theme = keyof typeof themes;

export function savedTheme(): Theme {
  try {
    const key = localStorage.getItem("chess.theme");
    if (key && Object.hasOwn(themes, key)) return key as Theme;
  } catch { /* Storage may be disabled. */ }
  return "Forest";
}
