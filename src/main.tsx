import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadData } from "./lib/filter";
import type { Data, RawData } from "./lib/types";
import "./styles.css";

function Loader() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    // A separate, content-hashed file: browsers keep it until the CSVs change.
    import("./generated/data.json").then(
      (module) => setData(loadData(module.default as unknown as RawData)),
      () => setError(true),
    );
  }, []);
  if (error) return <p className="status">Couldn’t load the disc data. Reload to try again.</p>;
  if (!data) return <p className="status">Loading discs…</p>;
  return <App data={data} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Loader />
  </StrictMode>,
);
