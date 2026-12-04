import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Bookmark, ExternalLink, Maximize, RotateCw, Search, X,
} from "lucide-react";
import simulationsData from "../data/phetSimulations.json";
import "./phetLibrary.css";

type Simulation = {
  id: string;
  title: string;
  description: string;
  category: string;
  categories: string[];
  url: string;
  pageUrl: string;
  thumbnail: string;
  difficulty: string;
  tags: string[];
  language: string;
  verified: boolean;
  lastChecked: string;
};

const simulations = simulationsData as Simulation[];
const CATEGORIES = [
  "Physics", "Motion", "Forces", "Energy", "Gravity", "Waves and Sound",
  "Electricity and Magnetism", "Magnetism", "Optics", "Thermodynamics",
  "Quantum Physics", "Modern Physics",
];
const STORAGE_KEYS = {
  favorites: "simulab-phet-favorites-v1",
  history: "simulab-phet-history-v1",
  category: "simulab-phet-category-v1",
};

function readList(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch (error) {
    console.warn(`Could not read PhET preference "${key}".`, error);
    return [];
  }
}

function SimulationImage({ simulation }: { simulation: Simulation }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <div className="phet-card-placeholder" aria-hidden="true"><span>PhET</span></div>;
  }

  return <img
    src={simulation.thumbnail}
    alt=""
    loading="lazy"
    onError={() => setFailed(true)}
  />;
}

export default function PhetLibrary() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.category);
      return saved && CATEGORIES.includes(saved) ? saved : "Physics";
    } catch (error) {
      console.warn("Could not read the saved PhET category.", error);
      return "Physics";
    }
  });
  const [favorites, setFavorites] = useState(() => readList(STORAGE_KEYS.favorites));
  const [history, setHistory] = useState(() => readList(STORAGE_KEYS.history).slice(0, 10));
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sort, setSort] = useState<"alphabetical" | "category" | "recent" | "favorites">("alphabetical");
  const [activeSimulation, setActiveSimulation] = useState<Simulation | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [frameState, setFrameState] = useState<"loading" | "loaded" | "error">("loading");
  const [viewerMessage, setViewerMessage] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(favorites));
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 10)));
      localStorage.setItem(STORAGE_KEYS.category, category);
    } catch (error) {
      console.warn("Could not save PhET preferences to this browser.", error);
    }
  }, [category, favorites, history]);

  useEffect(() => {
    if (!activeSimulation) return;
    setFrameState("loading");
    setViewerMessage("");
    const timeout = window.setTimeout(() => {
      setFrameState((current) => current === "loading" ? "error" : current);
    }, 18000);
    return () => window.clearTimeout(timeout);
  }, [activeSimulation, reloadKey]);

  useEffect(() => {
    if (!activeSimulation) return;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setViewerMessage("");
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [activeSimulation]);

  const filteredSimulations = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    const filtered = simulations.filter((simulation) => {
      const matchesCategory = category === "Physics" || simulation.categories.includes(category);
      const matchesSearch = !search || [
        simulation.title, simulation.description, simulation.category,
        ...simulation.categories, ...simulation.tags,
      ].join(" ").toLocaleLowerCase().includes(search);
      return matchesCategory && matchesSearch && (!favoritesOnly || favorites.includes(simulation.id));
    });

    return filtered.sort((a, b) => {
      if (sort === "recent") {
        const aIndex = history.indexOf(a.id);
        const bIndex = history.indexOf(b.id);
        return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) - (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex)
          || a.title.localeCompare(b.title);
      }
      if (sort === "favorites") {
        return Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || a.title.localeCompare(b.title);
      }
      if (sort === "category") {
        return a.category.localeCompare(b.category) || a.title.localeCompare(b.title);
      }
      return a.title.localeCompare(b.title);
    });
  }, [category, favorites, favoritesOnly, history, query, sort]);

  const toggleFavorite = (id: string) => {
    setFavorites((current) => current.includes(id)
      ? current.filter((saved) => saved !== id)
      : [...current, id]);
  };

  const openSimulation = (simulation: Simulation) => {
    setActiveSimulation(simulation);
    setReloadKey(0);
    setFrameState("loading");
    setHistory((current) => [simulation.id, ...current.filter((id) => id !== simulation.id)].slice(0, 10));
  };

  const toggleFullscreen = async () => {
    const viewer = document.querySelector<HTMLElement>(".phet-viewer");
    if (!viewer) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await viewer.requestFullscreen();
      setViewerMessage("");
    } catch (error) {
      console.error("Could not switch the PhET viewer to fullscreen.", error);
      setViewerMessage("Fullscreen is unavailable in this browser. You can still open the simulation on PhET.");
    }
  };

  if (activeSimulation) {
    return <section className="phet-viewer" aria-label="PhET simulation viewer">
      <header className="phet-viewer-header">
        <button className="button button-quiet" onClick={() => setActiveSimulation(null)}><ArrowLeft size={14} />Вернуться назад</button>
        <div className="phet-viewer-title"><span>PhET Interactive Simulations</span><h2>{activeSimulation.title}</h2></div>
        <div className="phet-viewer-actions">
          <button className="button button-quiet" onClick={() => setReloadKey((key) => key + 1)} aria-label="Reload simulation"><RotateCw size={14} />Reload</button>
          <button className="button button-quiet" onClick={toggleFullscreen} aria-label="Toggle fullscreen"><Maximize size={14} />Fullscreen</button>
          <a className="button button-primary" href={activeSimulation.pageUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />Open on PhET</a>
        </div>
      </header>
      <div className="phet-frame-wrap">
        {frameState === "loading" && <div className="phet-frame-status" role="status"><span className="phet-spinner" />Connecting to PhET…</div>}
        <iframe
          key={`${activeSimulation.id}-${reloadKey}`}
          className="phet-frame"
          src={activeSimulation.url}
          title={activeSimulation.title}
          allowFullScreen
          onLoad={() => setFrameState("loaded")}
          onError={() => setFrameState("error")}
        />
      </div>
      <div className={`phet-viewer-note ${frameState === "error" ? "is-error" : ""}`}>
        {frameState === "error"
          ? "The embedded simulation did not respond. PhET may restrict embedding or the network may be unavailable."
          : "PhET is an external site. The browser cannot inspect its cross-origin content; if the frame is blank, open the official simulation page."}
        {viewerMessage && <span>{viewerMessage}</span>}
        <a href={activeSimulation.pageUrl} target="_blank" rel="noopener noreferrer">Official PhET page <ExternalLink size={12} /></a>
      </div>
    </section>;
  }

  return <section className="phet-library" aria-label="PhET Physics simulation library">
    <div className="phet-library-heading">
      <div><span className="eyebrow-label">PHYSICS / INTERACTIVE SIMULATIONS</span><h2>PhET Library</h2><p>Browse official PhET HTML5 physics simulations. They load from PhET servers and are not stored in Simulab.</p></div>
      <span className="phet-total">{simulations.length} official simulations</span>
    </div>

    <div className="phet-controls">
      <label className="phet-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, description, or tags…" /></label>
      <label className="phet-sort-label"><span>Sort</span><select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}><option value="alphabetical">Alphabetical</option><option value="category">Category</option><option value="recent">Recently opened</option><option value="favorites">Favorites first</option></select></label>
      <button className={`button ${favoritesOnly ? "button-primary" : "button-quiet"}`} onClick={() => setFavoritesOnly((value) => !value)}><Bookmark size={14} fill={favoritesOnly ? "currentColor" : "none"} />Favorites</button>
      <span className="phet-result-count">{filteredSimulations.length} shown</span>
    </div>

    <div className="phet-category-list" aria-label="Simulation categories">
      {CATEGORIES.map((item) => <button key={item} className={category === item ? "is-selected" : ""} onClick={() => setCategory(item)}>{item}</button>)}
    </div>

    {filteredSimulations.length
      ? <div className="phet-card-grid">{filteredSimulations.map((simulation) => {
        const isFavorite = favorites.includes(simulation.id);
        return <article className="panel phet-card" key={simulation.id}>
          <button className="phet-card-image" onClick={() => openSimulation(simulation)} aria-label={`Launch ${simulation.title}`}><SimulationImage simulation={simulation} /><span className="phet-launch-overlay">Launch simulation</span></button>
          <div className="phet-card-content">
            <div className="phet-card-meta"><span>{simulation.category}</span><button className={`phet-favorite ${isFavorite ? "is-favorite" : ""}`} onClick={() => toggleFavorite(simulation.id)} aria-label={isFavorite ? `Remove ${simulation.title} from favorites` : `Add ${simulation.title} to favorites`} title={isFavorite ? "Remove from favorites" : "Add to favorites"}><Bookmark size={15} fill={isFavorite ? "currentColor" : "none"} /></button></div>
            <h3>{simulation.title}</h3>
            <p>{simulation.description}</p>
            <div className="phet-card-tags">{simulation.categories.filter((tag) => tag !== "Physics").slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}</div>
            <div className="phet-card-footer"><span>{simulation.difficulty}</span><button className="button button-primary" onClick={() => openSimulation(simulation)}>Launch <ExternalLink size={13} /></button></div>
          </div>
        </article>;
      })}</div>
      : <div className="panel phet-empty"><Search size={20} /><b>No simulations found</b><span>Try another search or category.</span><button className="button button-quiet" onClick={() => { setQuery(""); setFavoritesOnly(false); setCategory("Physics"); }}><X size={13} />Clear filters</button></div>}

    <footer className="phet-attribution">
      <span>PhET Interactive Simulations · University of Colorado Boulder</span>
      <a href="https://phet.colorado.edu/en/licensing" target="_blank" rel="noopener noreferrer">PhET licensing <ExternalLink size={12} /></a>
      <span>Review PhET's licensing terms before reuse.</span>
    </footer>
  </section>;
}
