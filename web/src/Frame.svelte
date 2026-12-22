<script lang="ts">
  import Photo from '@tabler/icons-svelte/icons/photo';
  import type { Photo as PcPhoto, PhotoList } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { native } from './dictation.ts';
  import type { T } from './i18n.ts';
  import { every } from './net.ts';

  /**
   * A photo frame: a folder of the PC (iCloud Photos, for one) or an album of this phone, chosen in the editor
   * ("pc:<folder>" or "phone:<album id>"). A new photo every 30 s, in random order, with its date and place.
   */
  interface Props { title: string; source: string; lang: string; t: T }
  let { title, source, lang, t }: Props = $props();

  interface Shown { src: string; taken: number | null; place: string }
  const where = $derived(source.startsWith('phone:') ? 'phone' : 'pc');
  const value = $derived(source.replace(/^(pc|phone):/, '').trim() || (source.startsWith('phone:') ? '' : '%USERPROFILE%\\iCloudPhotos'));
  let list = $state<{ key: string; taken: number | null }[] | null>(null);
  let problem = $state('');
  let shown = $state<Shown | null>(null), next = $state<Shown | null>(null);
  let order: number[] = [], at = 0;
  let box = $state<HTMLElement>();
  const places = new Map<string, string>();

  function shuffle(n: number) {
    order = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    at = 0;
  }

  async function loadList() {
    problem = '';
    if (where === 'phone') {
      if (!native?.photosIn) { list = []; problem = 'appOnly'; return; }
      if (!value) { list = []; problem = 'none'; return; }
      const got = JSON.parse(native.photosIn(value)) as { id: number; taken: number | null }[];
      list = got.map((p) => ({ key: String(p.id), taken: p.taken }));
    } else {
      const got = await api<PhotoList | null>('GET', `/api/photos?folder=${encodeURIComponent(value)}`);
      if (!got) { list = []; problem = 'windows'; return; }
      if (got.problem) { list = []; problem = got.problem; return; }
      list = (got.list ?? []).map((p) => ({ key: p.path, taken: p.time }));
    }
    shuffle(list.length);
  }

  function placeOf(lat: number | null, lon: number | null): string {
    if (lat == null || lon == null || !native?.place) return '';
    const k = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    if (!places.has(k)) places.set(k, native.place(lat, lon, lang));
    return places.get(k) ?? '';
  }

  async function fetchOne(i: number): Promise<Shown | null> {
    const item = list?.[i];
    if (!item) return null;
    const max = Math.min(2000, Math.round(Math.max(box?.clientWidth ?? 600, box?.clientHeight ?? 400) * (devicePixelRatio || 1)));
    if (where === 'phone') return { src: `/phone-photo/${item.key}?max=${max}`, taken: item.taken, place: '' };
    const p = await api<PcPhoto>('GET', `/api/photos/get?path=${encodeURIComponent(item.key)}&max=${max}`).catch(() => null);
    if (!p) return null;
    return { src: `data:image/jpeg;base64,${p.data}`, taken: p.taken ?? item.taken, place: placeOf(p.lat, p.lon) };
  }

  async function advance() {
    if (!list?.length) return;
    for (let tries = 0; tries < 4; tries++) {
      if (at >= order.length) shuffle(list.length);
      const got = next ?? (await fetchOne(order[at]));
      next = null;
      at++;
      if (got) { shown = got; break; }
    }
    if (at >= order.length) shuffle(list.length);
    fetchOne(order[at]).then((n) => { next = n; if (n) { const img = new Image(); img.src = n.src; } });
  }

  $effect(() => {
    void where; void value;
    shown = null; next = null; list = null;
    let first = true;
    const stopList = every(async () => { await loadList(); if (first) { first = false; await advance(); } }, () => 30 * 60_000);
    const timer = setInterval(() => void advance(), 30_000);
    const again = () => void loadList().then(advance);
    addEventListener('phonedeck-photos', again);
    return () => { stopList(); clearInterval(timer); removeEventListener('phonedeck-photos', again); };
  });

  const date = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const message = $derived(problem === 'none' ? t('frameNone') : problem === 'missing' ? t('frameMissing') : problem === 'appOnly' ? t('frameAppOnly') : problem === 'windows' ? t('windowsOnly') : '');
</script>

<div class="frame" bind:this={box}>
  {#if shown}
    {#key shown.src}<img src={shown.src} alt="" />{/key}
    {#if shown.taken || shown.place}<div class="caption"><span>{date(shown.taken)}</span>{#if shown.place}<span>{shown.place}</span>{/if}</div>{/if}
  {:else}
    <div class="empty">
      <span class="label"><Photo size="1.1em" />{title || t('w_frame')}</span>
      <span class="note">{list === null ? t('loading') : message || (list.length ? t('loading') : t('frameEmpty'))}</span>
    </div>
  {/if}
</div>

<style>
  .frame { flex: 1; min-height: 0; position: relative; overflow: hidden; border-radius: inherit; margin: -10px -14px; }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; animation: fade .8s ease; }
  @keyframes fade { from { opacity: 0; } }
  .caption { position: absolute; left: 0; right: 0; bottom: 0; padding: 18px 12px 8px; display: flex; justify-content: space-between; gap: 8px;
    background: linear-gradient(transparent, rgb(0 0 0 / .6)); color: #fff; font-size: .78rem; text-shadow: 0 1px 2px rgb(0 0 0 / .5); }
  .empty { padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; height: 100%; box-sizing: border-box; }
</style>
