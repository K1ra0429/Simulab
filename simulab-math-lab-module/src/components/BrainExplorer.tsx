import { useState } from "react";
import BrainViewer from "../brain/BrainViewer";

export default function BrainExplorer() {
  const [ready, setReady] = useState(false);

  return <div className="brain-hero-model">
    <BrainViewer
      region={null}
      autoRotate
      exploded={false}
      wireframe={false}
      onReady={() => setReady(true)}
      onManual={() => {}}
      onPick={() => {}}
    />
    {!ready && <div className="brain-hero-loading" aria-hidden="true"><span /></div>}
  </div>;
}
