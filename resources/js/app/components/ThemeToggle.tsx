import { Moon, Sun } from "lucide-react";
import { useTheme } from "../theme";
import { t } from "../i18n";

/**
 * Day / Night switch. `tone="light"` for white headers, `tone="dark"` on the black sidebars,
 * `withLabel` to show "Night mode" / "Day mode" next to the icon.
 */
export function ThemeToggle({ tone = "light", withLabel = false, className = "" }: { tone?: "light" | "dark"; withLabel?: boolean; className?: string }) {
  const [theme, toggle] = useTheme();
  const night = theme === "dark";
  const label = t(night ? "Switch to day mode" : "Switch to night mode");
  const tones = {
    light: "text-slate-600 hover:bg-slate-100 hover:text-brand-dark",
    dark: "text-slate-400 hover:bg-white/10 hover:text-white",
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={label}
      aria-label={label}
      aria-pressed={night}
      className={`inline-flex items-center gap-2 rounded-full p-2 transition-colors ${tones[tone]} ${className}`}
    >
      <span className="relative block w-5 h-5">
        {/* the icon shows the mode a click switches to: moon by day, sun by night */}
        <Sun size={20} className={`absolute inset-0 transition-all duration-300 ${night ? "opacity-100 rotate-0 scale-100" : "opacity-0 -rotate-90 scale-50"}`} />
        <Moon size={20} className={`absolute inset-0 transition-all duration-300 ${night ? "opacity-0 rotate-90 scale-50" : "opacity-100 rotate-0 scale-100"}`} />
      </span>
      {withLabel && <span className="text-sm font-semibold pr-1">{t(night ? "Day mode" : "Night mode")}</span>}
    </button>
  );
}
