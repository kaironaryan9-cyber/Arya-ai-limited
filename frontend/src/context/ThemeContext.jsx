import { createContext, useContext, useEffect, useState } from "react";

const ThemeCtx = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem("arya_theme") || "dark");
  const [accent, setAccent] = useState(() => localStorage.getItem("arya_accent") || "#E97F45");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("arya_theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty("--primary", accent);
    localStorage.setItem("arya_accent", accent);
  }, [accent]);

  return (
    <ThemeCtx.Provider value={{ theme, setTheme, accent, setAccent }}>
      {children}
    </ThemeCtx.Provider>
  );
}

export const useTheme = () => useContext(ThemeCtx);
