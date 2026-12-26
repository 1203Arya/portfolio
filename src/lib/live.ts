import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import { Strands } from "./strands/engine";

gsap.registerPlugin(CustomEase, ScrollTrigger, SplitText);
// The same curves as --ease-out and --ease-in-out in globals.scss.
CustomEase.create("arrive", "0.16, 1, 0.3, 1");
CustomEase.create("strand", "0.65, 0, 0.35, 1");
gsap.defaults({ ease: "arrive", duration: 0.5 });
ScrollTrigger.config({ ignoreMobileResize: true });

/** Everything that moves. Loaded after the first paint, and only when motion is on. */
export async function start(canvas: HTMLCanvasElement) {
  await document.fonts.ready;
  const strands = new Strands(canvas);
  const lenis = window.matchMedia("(pointer: fine)").matches ? new Lenis({ lerp: 0.11, autoRaf: false, anchors: false }) : null;
  const raf = (time: number) => lenis?.raf(time * 1000);
  lenis?.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(lenis ? 0 : 500);
  strands.start();

  // Opening panels and late images change the page height.
  let height = 0;
  const watch = new ResizeObserver(() => {
    if (document.body.offsetHeight === height) return;
    height = document.body.offsetHeight;
    strands.restop();
    ScrollTrigger.refresh();
  });
  watch.observe(document.body);

  return {
    gsap,
    ScrollTrigger,
    SplitText,
    strands,
    lenis,
    seen: false,
    stop() {
      watch.disconnect();
      gsap.ticker.remove(raf);
      lenis?.destroy();
      strands.dispose();
    },
  };
}
export type Live = Awaited<ReturnType<typeof start>>;
