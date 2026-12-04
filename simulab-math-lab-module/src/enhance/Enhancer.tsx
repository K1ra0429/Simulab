import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Icon, type IconName } from "./icons";
import { evaluate, formatResult, looksLikeMath } from "./calc";
import { ACCENTS, applyPrefs, readPrefs, savePrefs, type Accent, type Prefs } from "./prefs";

type Command = { id: string; group: string; label: string; hint?: string; icon: IconName; keywords?: string; run: () => void };
type Toast = { id: number; text: string };

const HISTORY_KEY = "simulab-math-history-v1";
const NAV_TARGETS = [
  "Dashboard", "Math Lab", "Physics Lab", "Code Lab", "Engineering Lab", "Science Lab", "Research Hub",
  "Calculator", "Graph Studio", "Reports", "Library",
  "Function Explorer", "Calculus Lab", "Matrix Calculator", "Geometry Lab", "Trigonometry Lab",
  "Concepts", "Formulas", "Unit Converter", "Projects",
];
const GLOW_SELECTOR = ".panel, .quick-tool, .science-formula-card, .overview-stat, .data-stat-card, .home-lab-card";

function goTo(label: string) {
  const find = () => document.querySelector<HTMLButtonElement>(`.sidebar button[aria-label="${label}"]`);
  const direct = find();
  if (direct) { direct.click(); return; }
  const toggle = document.querySelector<HTMLButtonElement>('.sidebar button[aria-label="Toggle math library"]');
  if (toggle && toggle.getAttribute("aria-expanded") !== "true") toggle.click();
  window.setTimeout(() => find()?.click(), 90);
}

function score(query: string, text: string) {
  const q = query.toLowerCase(); const t = text.toLowerCase();
  if (!q) return 1;
  const at = t.indexOf(q);
  if (at >= 0) return 100 - at;
  let i = 0;
  for (const ch of t) { if (ch === q[i]) i++; if (i === q.length) return 20; }
  return 0;
}

function readHistory(): { expression: string; result: string; type: string }[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(raw) ? raw.slice(0, 5).filter((item) => item && typeof item.result === "string") : [];
  } catch { return []; }
}

export default function Enhancer() {
  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs());
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dockRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((item) => item.id !== id)), 2600);
  }, []);

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((current) => { const next = { ...current, ...patch }; applyPrefs(next); savePrefs(next); return next; });
  }, []);

  const toggleTheme = useCallback(() => {
    const next = prefs.theme === "dark" ? "light" : "dark";
    const doc = document as Document & { startViewTransition?: (callback: () => void) => unknown };
    if (doc.startViewTransition && !prefs.calm) doc.startViewTransition(() => update({ theme: next }));
    else update({ theme: next });
  }, [prefs.theme, prefs.calm, update]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => toast("Fullscreen is blocked by the browser."));
  }, [toast]);

  const toggleFocus = useCallback(() => {
    setFocusMode((value) => { document.documentElement.classList.toggle("sl-focus", !value); return !value; });
  }, []);

  const scrollTop = useCallback(() => window.scrollTo({ top: 0, behavior: "smooth" }), []);

  const exportBackup = useCallback(() => {
    const data: Record<string, string> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("simulab")) data[key] = localStorage.getItem(key) ?? "";
      }
    } catch { toast("Cannot read local storage."); return; }
    const payload = { app: "simulab", version: 1, exported: new Date().toISOString(), data };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url; link.download = `simulab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(`Backup saved · ${Object.keys(data).length} records`);
  }, [toast]);

  const importBackup = useCallback((file: File) => {
    file.text().then((text) => {
      const parsed = JSON.parse(text);
      if (!parsed || parsed.app !== "simulab" || typeof parsed.data !== "object" || parsed.data === null) throw new Error("bad");
      const entries = Object.entries(parsed.data as Record<string, unknown>).filter(([key, value]) => key.startsWith("simulab") && typeof value === "string");
      if (!entries.length) throw new Error("empty");
      if (!window.confirm(`Restore ${entries.length} records? Current data with the same names will be replaced.`)) return;
      for (const [key, value] of entries) localStorage.setItem(key, value as string);
      toast("Backup restored — reloading…");
      window.setTimeout(() => window.location.reload(), 700);
    }).catch(() => toast("This file is not a valid SIMULAB backup."));
  }, [toast]);

  const closePalette = useCallback(() => { setPalette(false); setQuery(""); setSelected(0); }, []);
  const openPalette = useCallback(() => { setOpen(false); setPalette(true); setSelected(0); }, []);

  /* ---------- команды ---------- */
  const commands = useMemo<Command[]>(() => {
    const list: Command[] = NAV_TARGETS.map((label) => ({ id: `go:${label}`, group: "Go to", label, icon: "arrow", run: () => goTo(label) }));
    list.push(
      { id: "a:search", group: "Actions", label: "Search everything…", hint: "Ctrl K", icon: "search", keywords: "find global", run: () => window.setTimeout(() => document.querySelector<HTMLInputElement>(".global-search input")?.focus(), 30) },
      { id: "a:theme", group: "Actions", label: prefs.theme === "dark" ? "Switch to light theme" : "Switch to dark theme", icon: prefs.theme === "dark" ? "sun" : "moon", keywords: "theme dark light mode", run: toggleTheme },
      { id: "a:focus", group: "Actions", label: focusMode ? "Exit focus mode" : "Focus mode (hide sidebar)", icon: "focus", keywords: "zen sidebar", run: toggleFocus },
      { id: "a:full", group: "Actions", label: fullscreen ? "Exit fullscreen" : "Enter fullscreen", icon: "expand", run: toggleFullscreen },
      { id: "a:calm", group: "Actions", label: prefs.calm ? "Turn animations on" : "Calm mode (reduce animations)", icon: "wind", keywords: "motion reduce", run: () => update({ calm: !prefs.calm }) },
      { id: "a:export", group: "Data", label: "Export backup (JSON)", icon: "download", keywords: "save download", run: exportBackup },
      { id: "a:import", group: "Data", label: "Import backup…", icon: "upload", keywords: "restore upload", run: () => fileRef.current?.click() },
      { id: "a:top", group: "Actions", label: "Scroll to top", icon: "up", run: scrollTop },
    );
    for (const accent of ACCENTS) list.push({ id: `accent:${accent.id}`, group: "Accent", label: `Accent: ${accent.label}`, icon: "palette", keywords: "color colour", run: () => update({ accent: accent.id as Accent }) });
    return list;
  }, [prefs.theme, prefs.calm, focusMode, fullscreen, toggleTheme, toggleFocus, toggleFullscreen, exportBackup, scrollTop, update]);

  const rows = useMemo(() => {
    const result: Command[] = [];
    const math = looksLikeMath(query) ? evaluate(query) : null;
    if (math !== null) {
      const text = formatResult(math);
      result.push({ id: "calc", group: "Calculator", label: `= ${text}`, hint: query.trim(), icon: "calc", run: () => { navigator.clipboard?.writeText(text).then(() => toast(`Copied ${text}`)).catch(() => toast(text)); } });
    }
    const q = query.trim();
    if (!q) {
      for (const item of readHistory()) {
        result.push({ id: `h:${item.expression}:${item.result}`, group: "Recent results", label: `${item.expression.slice(0, 48)} → ${item.result.slice(0, 40)}`, hint: item.type, icon: "clock", run: () => { navigator.clipboard?.writeText(item.result).then(() => toast("Result copied")).catch(() => undefined); } });
      }
    }
    const ranked = commands.map((cmd) => ({ cmd, s: score(q, `${cmd.label} ${cmd.group} ${cmd.keywords || ""}`) })).filter((x) => x.s > 0).sort((a, b) => (q ? b.s - a.s : 0));
    return [...result, ...ranked.map((x) => x.cmd)].slice(0, 40);
  }, [commands, query, toast]);

  /* ---------- глобальные эффекты ---------- */
  useEffect(() => { applyPrefs(prefs); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if ((mod && event.key === ".") || (event.altKey && event.key.toLowerCase() === "k")) { event.preventDefault(); setPalette((value) => !value); setQuery(""); setSelected(0); setOpen(false); }
      else if (event.altKey && event.key.toLowerCase() === "t") { event.preventDefault(); toggleTheme(); }
      else if (event.altKey && event.key.toLowerCase() === "f") { event.preventDefault(); toggleFocus(); }
      else if (event.key === "Escape") { setOpen(false); if (palette) closePalette(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [palette, closePalette, toggleTheme, toggleFocus]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
        progressRef.current?.style.setProperty("--sl-scroll", String(ratio));
        setShowTop(window.scrollY > 420);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); if (frame) cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      if (frame) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(GLOW_SELECTOR) : null;
      if (!target) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = target.getBoundingClientRect();
        target.style.setProperty("--mx", `${event.clientX - rect.left}px`);
        target.style.setProperty("--my", `${event.clientY - rect.top}px`);
      });
    };
    const onDown = (event: PointerEvent) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>(".button") : null;
      if (!button || (button as HTMLButtonElement).disabled || document.documentElement.classList.contains("sl-calm")) return;
      const rect = button.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 2;
      const ripple = document.createElement("span");
      ripple.className = "sl-ripple";
      ripple.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - rect.left - size / 2}px;top:${event.clientY - rect.top - size / 2}px`;
      button.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 700);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => { document.removeEventListener("pointermove", onMove); document.removeEventListener("pointerdown", onDown); if (frame) cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => { if (dockRef.current && event.target instanceof Node && !dockRef.current.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => { if (palette) window.setTimeout(() => inputRef.current?.focus(), 30); }, [palette]);
  useEffect(() => { listRef.current?.querySelector<HTMLElement>(".is-sel")?.scrollIntoView({ block: "nearest" }); }, [selected, rows]);

  const runRow = (row: Command | undefined) => { if (!row) return; closePalette(); window.setTimeout(row.run, 20); };
  const onPaletteKey = (event: ReactKeyboardEvent) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setSelected((value) => Math.min(rows.length - 1, value + 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setSelected((value) => Math.max(0, value - 1)); }
    else if (event.key === "Enter") { event.preventDefault(); runRow(rows[selected]); }
  };

  const dockItems: { id: string; label: string; icon: IconName; on?: boolean; run: () => void; hidden?: boolean }[] = [
    { id: "top", label: "Back to top", icon: "up", run: scrollTop, hidden: !showTop },
    { id: "pal", label: "Command palette · Ctrl .", icon: "search", run: openPalette },
    { id: "theme", label: prefs.theme === "dark" ? "Light theme · Alt T" : "Dark theme · Alt T", icon: prefs.theme === "dark" ? "sun" : "moon", run: toggleTheme },
    { id: "focus", label: "Focus mode · Alt F", icon: "focus", on: focusMode, run: toggleFocus },
    { id: "full", label: "Fullscreen", icon: "expand", on: fullscreen, run: toggleFullscreen },
    { id: "calm", label: "Calm mode", icon: "wind", on: prefs.calm, run: () => update({ calm: !prefs.calm }) },
    { id: "exp", label: "Export backup", icon: "download", run: exportBackup },
    { id: "imp", label: "Import backup", icon: "upload", run: () => fileRef.current?.click() },
  ].filter((item) => !item.hidden);

  let groupShown = "";
  return (
    <>
      <div className="sl-progress" ref={progressRef} aria-hidden="true" />
      <div className="sl-grain" aria-hidden="true" />

      <div ref={dockRef} className={`sl-dock ${open ? "is-open" : ""}`}>
        <div className="sl-dock-menu">
          <div className="sl-dock-item" style={{ "--sl-n": dockItems.length } as CSSProperties}>
            <span className="sl-dock-label">Accent colour</span>
            <div className="sl-swatches" role="radiogroup" aria-label="Accent colour">
              {ACCENTS.map((accent) => (
                <button key={accent.id} type="button" role="radio" aria-checked={prefs.accent === accent.id} aria-label={accent.label} title={accent.label}
                  className={`sl-swatch ${prefs.accent === accent.id ? "is-on" : ""}`} style={{ "--c": accent.color } as CSSProperties} onClick={() => update({ accent: accent.id })} />
              ))}
            </div>
          </div>
          {[...dockItems].reverse().map((item, index) => (
            <div key={item.id} className="sl-dock-item" style={{ "--sl-n": dockItems.length - 1 - index } as CSSProperties}>
              <span className="sl-dock-label">{item.label}</span>
              <button type="button" className={`sl-dock-btn ${item.on ? "is-on" : ""}`} aria-label={item.label} aria-pressed={item.on} tabIndex={open ? 0 : -1}
                onClick={() => { item.run(); if (item.id !== "theme" && item.id !== "focus" && item.id !== "calm" && item.id !== "full") setOpen(false); }}><Icon name={item.icon} /></button>
            </div>
          ))}
        </div>
        <button type="button" className="sl-dock-fab" aria-label="Quick actions" aria-expanded={open} onClick={() => setOpen((value) => !value)}><Icon name="plus" /></button>
      </div>

      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) importBackup(file); event.target.value = ""; }} />

      {palette && (
        <div className="sl-pal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closePalette(); }}>
          <div className="sl-pal" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onPaletteKey}>
            <div className="sl-pal-head">
              <Icon name="search" />
              <input ref={inputRef} value={query} placeholder="Jump to a lab, run an action, or type 2*(3+4)^2…" aria-label="Command"
                onChange={(event) => { setQuery(event.target.value); setSelected(0); }} />
              <span className="sl-kbd">Esc</span>
            </div>
            <div className="sl-pal-list" ref={listRef} role="listbox">
              {rows.length === 0 && <div className="sl-pal-empty">Nothing found for “{query}”</div>}
              {rows.map((row, index) => {
                const header = row.group !== groupShown ? row.group : null;
                groupShown = row.group;
                return (
                  <div key={`${row.id}:${index}`}>
                    {header && <div className="sl-pal-group">{header}</div>}
                    <button type="button" role="option" aria-selected={index === selected} className={`sl-pal-item ${index === selected ? "is-sel" : ""}`}
                      style={{ animationDelay: `${Math.min(index, 10) * 14}ms` }} onMouseMove={() => setSelected(index)} onClick={() => runRow(row)}>
                      <Icon name={row.icon} /><b>{row.label}</b>{row.hint && <small>{row.hint}</small>}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="sl-pal-foot"><span><i className="sl-kbd">↑↓</i> navigate</span><span><i className="sl-kbd">Enter</i> run / copy</span><span><i className="sl-kbd">Ctrl .</i> toggle</span></div>
          </div>
        </div>
      )}

      <div className="sl-toast-stack" aria-live="polite">{toasts.map((item) => <div key={item.id} className="sl-toast">{item.text}</div>)}</div>
    </>
  );
}
