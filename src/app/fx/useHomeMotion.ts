// Smooth scrolling (Lenis, MIT) and reveal-on-scroll for the home screen.

import { useEffect, type RefObject } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

export function useHomeMotion(wrapper: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>): { scrollTo: (id: string) => void } {
  useEffect(() => {
    const w = wrapper.current, c = content.current;
    if (!w || !c) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lenis: Lenis | null = null;
    let raf = 0;
    let wake = () => {};
    let stopWake = () => {};
    if (!reduced) {
      // allowNestedScroll: the playground's text box and the code blocks scroll on their own (Lenis docs, via Context7)
      lenis = new Lenis({ wrapper: w, content: c, duration: 1.1, smoothWheel: true, allowNestedScroll: true });
      (w as HTMLElement & { __lenis?: Lenis }).__lenis = lenis;
      // the frame loop runs only while the page is moving (or about to), so an idle page costs nothing
      let idleFrames = 0;
      const loop = (t: number) => {
        lenis!.raf(t);
        idleFrames = lenis!.isScrolling ? 0 : idleFrames + 1;
        raf = idleFrames > 12 ? 0 : requestAnimationFrame(loop);
      };
      wake = () => {
        idleFrames = 0;
        if (!raf) raf = requestAnimationFrame(loop);
      };
      for (const type of ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const) w.addEventListener(type, wake, { passive: true });
      w.addEventListener("scroll", wake, { passive: true });
      wake();
      stopWake = () => {
        for (const type of ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const) w.removeEventListener(type, wake);
        w.removeEventListener("scroll", wake);
      };
    }
    const items = [...c.querySelectorAll<HTMLElement>("[data-reveal]")];
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { root: w, rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    if (reduced) items.forEach((i) => i.classList.add("in"));
    else items.forEach((i) => io.observe(i));
    return () => {
      io.disconnect();
      stopWake();
      if (raf) cancelAnimationFrame(raf);
      lenis?.destroy();
    };
  }, [wrapper, content]);

  return {
    scrollTo(id) {
      const w = wrapper.current as (HTMLElement & { __lenis?: Lenis }) | null;
      const target = document.getElementById(id);
      if (!w || !target) return;
      if (w.__lenis) {
        w.__lenis.scrollTo(target, { offset: -8 });
        w.dispatchEvent(new Event("scroll")); // wakes the frame loop
      }
      else target.scrollIntoView({ block: "start" });
    },
  };
}
