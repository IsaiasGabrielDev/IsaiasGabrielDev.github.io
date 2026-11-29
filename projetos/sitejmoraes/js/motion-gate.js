// Sem defer: liga as portas já na primeira pintura (antes, as metades só apareciam depois do GSAP e viravam um LCP tardio).
// Mesma condição do matchMedia do motion.js; se o GSAP não carregar até o load, volta para a v1 e as portas nunca ficam fechadas.
if (matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 560px) and ((min-width: 761px) or (orientation: portrait))").matches) {
  document.documentElement.classList.add("motion");
  addEventListener("load", () => {
    if (!window.gsap || !window.ScrollTrigger || !window.SplitText) {
      document.documentElement.classList.add("motion-fallback");
      document.documentElement.classList.remove("motion");
    }
  });
}
