<script lang="ts">
  import type { Weather } from '../../shared/types.ts';
  import { sky } from './i18n.ts';
  import { cityMinute, minuteOf } from './weather.ts';

  /** The weather as a landscape: its light follows the city's hour, and clouds, rain, snow, stars and lightning move. Fills whatever holds it. */
  interface Props { weather: Weather; now: number }
  let { weather, now }: Props = $props();

  const kind = $derived(sky(weather.code, 'en').icon);
  const bright = $derived(kind === 'sun' || weather.code === 2);
  const minute = $derived(cityMinute(weather, now));
  const rise = $derived(minuteOf(weather.days[0]?.sunrise) ?? 360), set = $derived(minuteOf(weather.days[0]?.sunset) ?? 1080);
  /** Around the sunrise and the sunset the sky is red. */
  const phase = $derived(Math.abs(minute - rise) < 40 ? 'dawn' : Math.abs(minute - set) < 45 ? 'dusk' : (minute > rise && minute < set) ? 'day' : 'night');
  /** Where the sun is on its way, from 0 to 1; at night, the moon. */
  const way = $derived(phase === 'night' ? .7 : Math.min(1, Math.max(0, (minute - rise) / Math.max(1, set - rise))));
  const orb = $derived({ x: 32 + way * 34, y: phase === 'night' ? 26 : 58 - Math.sin(way * Math.PI) * 34 });
  // Sky above and below, far mountains, near hills, clouds.
  const colours = $derived.by(() => {
    const night = phase === 'night';
    if (kind === 'storm') return night ? ['#11131f', '#2b2e45', '#1c1f31', '#0d0f1a', '#474b66'] : ['#2a2f45', '#5a607c', '#363c54', '#1d2133', '#7b829c'];
    if (kind === 'rain') return night ? ['#121a29', '#2c3a50', '#1d293b', '#0e1521', '#46536a'] : ['#33435a', '#6f8299', '#435670', '#243449', '#91a0b4'];
    if (kind === 'snow') return night ? ['#1a2338', '#4a5a78', '#6c7d99', '#93a4bd', '#5d6b86'] : ['#5f7899', '#a3b6cc', '#8fa5bf', '#c6d4e3', '#c3d0de'];
    if (kind === 'fog') return night ? ['#1b212c', '#3f4856', '#2f3744', '#1a202a', '#59636f'] : ['#6d7a89', '#aab4be', '#8693a1', '#5b6876', '#c4ccd4'];
    if (night) return ['#0a1030', '#29346c', '#1a2350', '#0b1130', '#3a4473'];
    if (phase === 'dawn') return ['#41609f', '#f0b083', '#7a6a92', '#3a3d63', '#f3cdb6'];
    if (phase === 'dusk') return ['#3b3f7e', '#ea8b56', '#6a4672', '#352848', '#e7a58c'];
    return bright ? ['#2369bd', '#83bbea', '#4a7fae', '#2b6552', '#f4f8fc'] : ['#4a678e', '#9fb4cb', '#5d7a99', '#33545a', '#d3dde8'];
  });
  /** Left and top in %, size, and seconds of its way: more of them the more covered it is. */
  const clouds = $derived([[76, 24, 1, 17], [47, 33, .72, 23], [24, 12, .58, 29], [92, 42, .75, 20], [8, 20, .8, 26], [64, 40, .95, 22]].slice(0, weather.code === 0 ? 0 : weather.code === 1 ? 1 : weather.code === 2 ? 3 : 6));
  const stars = [[7, 12], [16, 34], [23, 8], [31, 24], [39, 11], [44, 38], [53, 7], [58, 28], [78, 10], [85, 36], [93, 16], [97, 30], [12, 48], [35, 46]];
</script>

<!-- Each thing that moves is a layer of its own that only slides or fades: nothing is drawn again, so it costs a phone very little. -->
<div class="scene" aria-hidden="true"><div class="air" style:background="linear-gradient({colours[0]}, {colours[1]} 78%)">
  {#if phase === 'night' && bright}{#each [0, 1] as half}<div class="stars" class:late={half}>{#each stars as [x, y], i (i)}{#if i % 2 === half}<i style:left="{x}%" style:top="{y}%" class:big={i % 3 === 0}></i>{/if}{/each}</div>{/each}{/if}
  {#if bright || weather.code === 3}
    <div class="orb" style:--x="{orb.x}%" style:top="{orb.y}%" style:opacity={bright ? 1 : .35}>
      {#if phase === 'night'}<svg viewBox="-52 -52 104 104"><circle r="34" fill="#f4efd2" opacity=".12" /><circle r="21" fill="#f4efd2" /><g fill="#d9d2ac"><circle cx="-6" cy="-5" r="4" /><circle cx="7" cy="6" r="3" /><circle cx="5" cy="-9" r="2" /></g></svg>
      {:else}<i class="halo"></i><svg viewBox="-52 -52 104 104"><circle r="38" fill="#ffdf85" opacity=".35" /><circle r="25" fill={phase === 'day' ? '#ffe07a' : '#ffc27a'} /></svg>{/if}
    </div>
  {/if}
  {#each clouds as [x, y, k, secs], i (i)}
    <svg class="cloud" viewBox="-66 -44 132 62" style:left="{x}%" style:top="{y}%" style:--k={k} style:opacity={bright ? .92 : .8} style:animation-duration="{secs}s" style:animation-delay="{-i * 5}s" fill={colours[4]}>
      <ellipse rx="64" ry="16" /><ellipse cx="-24" cy="-11" rx="27" ry="19" /><ellipse cx="13" cy="-17" rx="33" ry="25" /><ellipse cx="38" cy="-7" rx="22" ry="14" /></svg>
  {/each}
  {#if kind === 'storm'}<svg class="bolt" viewBox="0 0 48 100" fill="#ffe680"><path d="M26 0L2 46h20L8 88l44-58H30L48 0z" /></svg>{/if}
  <svg class="land" viewBox="0 120 600 180" preserveAspectRatio="none">
    <path fill={colours[2]} d="M0 214 L74 158 L132 196 L214 126 L292 190 L366 146 L436 198 L516 140 L600 200 V300 H0Z" />
    {#if kind === 'snow' || bright && phase === 'day'}<path fill="#fff" opacity=".75" d="M214 126l-26 22 14-3 10 8 11-9 15 5zM516 140l-24 18 13-2 10 7 10-8 15 4z" />{/if}
    <path fill={colours[3]} d="M0 252 Q90 206 196 236 T398 226 T600 240 V300 H0Z" />
    <g fill={colours[3]}>{#each [[52, 236, 1], [70, 234, .7], [470, 230, .9], [492, 232, 1.15], [512, 234, .75]] as [x, y, k], i (i)}<path transform="translate({x} {y}) scale({k})" d="M0 -34 L9 -14 H5 L13 4 H-13 L-5 -14 H-9Z" />{/each}</g>
  </svg>
  {#if kind === 'fog'}{#each [[-10, 50, 88], [18, 64, 96], [-6, 78, 100]] as [x, y, w], i (i)}<i class="mist" style:left="{x}%" style:top="{y}%" style:width="{w}%" style:background={colours[4]} style:animation-delay="{-i * 7}s"></i>{/each}{/if}
  {#if kind === 'rain' || kind === 'storm'}<i class="fall drops" class:soft={weather.code <= 57}></i>{:else if kind === 'snow'}<i class="fall flakes"></i><i class="fall flakes far"></i>{/if}
  <i class="shade"></i>
</div></div>

<style>
  /* Two boxes: the outer one takes the shape of the card, the inner one is what everything is measured by. */
  .scene { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none; contain: strict; isolation: isolate; }
  .air { position: absolute; inset: 0; container-type: size; }
  .orb { position: absolute; left: clamp(var(--from, 0%), var(--x), var(--to, 100%)); width: min(27cqw, 44cqh); aspect-ratio: 1; transform: translate(-50%, -50%); }
  .orb svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .halo { position: absolute; inset: 0; border-radius: 50%; background: #ffd76a; opacity: .22; animation: breathe 6s ease-in-out infinite alternate; will-change: transform; }
  @keyframes breathe { from { transform: scale(.88); } to { transform: scale(1.12); } }
  .stars { position: absolute; inset: 0; animation: twinkle 4s ease-in-out infinite alternate; will-change: opacity; }
  .stars.late { animation-delay: -4s; }
  .stars i { position: absolute; width: 2px; height: 2px; border-radius: 50%; background: #fff; } .stars .big { width: 3px; height: 3px; }
  @keyframes twinkle { from { opacity: .35; } to { opacity: 1; } }
  .cloud { position: absolute; width: calc(min(34cqw, 52cqh) * var(--k)); height: auto; display: block; animation: drift 20s ease-in-out infinite alternate; will-change: transform; }
  @keyframes drift { from { transform: translate(-62%, -50%); } to { transform: translate(-38%, -50%); } }
  .land { position: absolute; left: 0; bottom: -1px; width: 100%; height: min(64%, 42cqw); display: block; }
  .mist { position: absolute; height: 7%; border-radius: 99px; opacity: .4; animation: mist 18s ease-in-out infinite alternate; will-change: transform; }
  @keyframes mist { from { transform: translateX(-5%); } to { transform: translateX(6%); } }
  /* So white words are read over a cloud or the snow. */
  .shade { position: absolute; inset: 0; background: linear-gradient(rgb(8 16 32 / .34), rgb(8 16 32 / .06) 45%, rgb(8 16 32 / .4)); }
  /* One repeated picture that slides by exactly its own height. */
  .fall { position: absolute; inset: -120px 0 0; will-change: transform; }
  .drops { animation: fall .62s linear infinite; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='120'%3E%3Cg stroke='%23cfe4ff' stroke-opacity='.6' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M12 8l-3 17M44 30l-3 17M74 4l-3 17M28 66l-3 17M62 78l-3 17M84 54l-3 17'/%3E%3C/g%3E%3C/svg%3E"); }
  .soft { opacity: .55; animation-duration: 1s; }
  .flakes { animation: fall 5s linear infinite; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='110' height='120'%3E%3Cg fill='%23fff'%3E%3Ccircle cx='14' cy='16' r='2.6'/%3E%3Ccircle cx='58' cy='44' r='2'/%3E%3Ccircle cx='92' cy='12' r='2.4'/%3E%3Ccircle cx='32' cy='84' r='2.2'/%3E%3Ccircle cx='80' cy='96' r='2.8'/%3E%3C/g%3E%3C/svg%3E"); }
  .far { animation-duration: 9s; opacity: .55; background-position: 48px 0; background-size: 70px 60px; }
  @keyframes fall { to { transform: translateY(120px); } }
  .bolt { position: absolute; left: 71%; top: 32%; height: 38%; width: auto; opacity: .16; animation: bolt 9s ease-out infinite; will-change: opacity; }
  @keyframes bolt { 0%, 88%, 100% { opacity: .16; } 91% { opacity: .95; } }
  /* What is behind a window rests. */
  :global(body:has(> .back)) .scene:not(:global(.picture) .scene) * { animation-play-state: paused; }
  @media (prefers-reduced-motion: reduce) { .scene * { animation: none; } .cloud { transform: translate(-50%, -50%); } }
</style>
