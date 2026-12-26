import './carousel.css';

/** A row of cards that a finger, a mouse or the arrows slide, with the one in the middle bigger (carousel.css draws them). */
export class Carousel {
  row = $state<HTMLElement>();
  /** Which card is in the middle. */
  at = $state(0);
  dragging = $state(false);
  /** It was just slid: the tap that ends it opens nothing. */
  slid = false;
  private pull: { x: number; from: number } | null = null;
  private turned = 0;

  readonly cards = () => [...(this.row?.children ?? [])] as HTMLElement[];
  private middleOf(el: HTMLElement) { return el.offsetLeft + el.offsetWidth / 2; }
  /** The further from the middle, the smaller. */
  readonly look = () => {
    if (!this.row) return;
    const here = this.row.scrollLeft + this.row.clientWidth / 2;
    let best = 0, least = Infinity;
    this.cards().forEach((el, i) => {
      const far = Math.abs(this.middleOf(el) - here);
      if (far < least) { least = far; best = i; }
      el.style.setProperty('--far', String(Math.min(1, far / el.offsetWidth).toFixed(3)));
    });
    this.at = best;
  };
  centre(i: number, smooth = true) {
    const el = this.cards()[i];
    if (el && this.row) this.row.scrollTo({ left: this.middleOf(el) - this.row.clientWidth / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  }

  // ---- A mouse slides them as a finger does ----
  down(e: PointerEvent, held = false) {
    this.slid = false;
    if (e.pointerType === 'mouse' && !e.button && this.row && !held) this.pull = { x: e.clientX, from: this.row.scrollLeft };
  }
  readonly drag = (e: PointerEvent) => {
    if (!this.pull || !this.row || (!this.slid && Math.abs(e.clientX - this.pull.x) < 6)) return;
    this.slid = this.dragging = true;
    this.row.scrollLeft = this.pull.from - (e.clientX - this.pull.x) * 1.2;
  };
  readonly up = () => { if (!this.pull) return; this.pull = null; if (this.dragging) { this.centre(this.at); setTimeout(() => (this.dragging = false), 260); } };
  readonly wheel = (node: HTMLElement) => {
    const turn = (e: WheelEvent) => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); if (Date.now() - this.turned < 180) return; this.turned = Date.now(); this.centre(Math.max(0, Math.min(this.cards().length - 1, this.at + Math.sign(e.deltaY)))); };
    node.addEventListener('wheel', turn, { passive: false });
    return { destroy: () => node.removeEventListener('wheel', turn) };
  };
}
