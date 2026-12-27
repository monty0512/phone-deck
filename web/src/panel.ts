import './theme.css';
import './widgets.css';

/** `?learn=all` is the tutorial, and `?learn=0.5.0` only what is new since that version. Its invented PC has to be there before the panel. */
const params = new URLSearchParams(location.search), learn = params.get('learn');
void (async () => {
  if (learn === null) { (await import('./open.ts')).open(null); return; }
  document.documentElement.classList.add('learning');
  Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => document.body.clientHeight || document.documentElement.clientHeight });
  const p = (await import('./practice.ts')).practice(params);
  (await import('./open.ts')).open(p, /^\d+(\.\d+){1,2}$/.test(learn) ? learn : '', params.has('first'), params.has('first') || params.has('new'));
})();
