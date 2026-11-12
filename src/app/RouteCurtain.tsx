// The iris that covers the view while it switches between the website and the computer:
// a circle grows out of the notch (or the middle of the rings), then fades off the new screen.

import { useCurtain, useIris } from "./route";

export function RouteCurtain() {
  const phase = useCurtain();
  const iris = useIris();
  return (
    <div className="curtain" data-phase={phase} aria-hidden="true">
      {iris && <div className="iris" style={{ ["--ix" as string]: `${iris.x}px`, ["--iy" as string]: `${iris.y}px` }} />}
    </div>
  );
}