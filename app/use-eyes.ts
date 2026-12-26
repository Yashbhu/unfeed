import { useEffect, type RefObject } from "react";
export function useEyes(ref: RefObject<SVGSVGElement | null>) {
  useEffect(() => {
    const svg = ref.current!;
    const pupils = Array.from(
      svg.querySelectorAll<SVGCircleElement>("circle.followEye"),
    );
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      timer = 0,
      x = 0,
      y = 0;
    function idle() {
      cancelAnimationFrame(frame);
      frame = 0;
      clearTimeout(timer);
      delete svg.dataset.tracking;
      pupils.forEach((p) => p.style.removeProperty("transform"));
    }
    function draw() {
      frame = 0;
      // Convert viewport coordinates into each tilted eye's own axes,
      // including the mirror transform on the left rail.
      const offsets = pupils.map((p) => {
        const matrix = p.closest("g")?.getScreenCTM();
        if (!matrix || !matrix.a || !matrix.d) return;
        const point = new DOMPoint(x, y).matrixTransform(matrix.inverse());
        const scale = Math.max(4, Math.hypot(point.x / 8, point.y / 3.4));
        return "translate(" + point.x / scale + "px," + point.y / scale + "px)";
      });
      svg.dataset.tracking = "";
      offsets.forEach((offset, i) => {
        if (offset) pupils[i].style.transform = offset;
      });
    }
    function follow(event: PointerEvent) {
      if (event.pointerType === "touch" || reduced.matches) return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(draw);
      clearTimeout(timer);
      timer = window.setTimeout(idle, 3000);
    }
    window.addEventListener("pointermove", follow);
    document.documentElement.addEventListener("pointerleave", idle);
    window.addEventListener("blur", idle);
    reduced.addEventListener("change", idle);
    return () => {
      idle();
      window.removeEventListener("pointermove", follow);
      document.documentElement.removeEventListener("pointerleave", idle);
      window.removeEventListener("blur", idle);
      reduced.removeEventListener("change", idle);
    };
  }, []);
}
