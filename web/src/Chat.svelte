<script lang="ts">
  import Setup from './Setup.svelte';
  import Twitch from '@tabler/icons-svelte/icons/brand-twitch';
  import type { T } from './i18n.ts';

  /**
   * A Twitch channel's chat, read only: the panel joins as an anonymous viewer (Twitch allows reading
   * without an account), so nothing is ever sent and no sign-in is needed.
   */
  interface Props { title: string; channel: string; t: T }
  let { title, channel, t }: Props = $props();

  interface Line { id: string; who: string; color: string; text: string; notice: boolean }
  let lines = $state<Line[]>([]);
  let phase = $state<'off' | 'joining' | 'live' | 'lost'>('off');
  const name = $derived(channel.trim().toLowerCase().replace(/^#|^https?:\/\/(www\.)?twitch\.tv\//, '').replace(/[^a-z0-9_]/g, '').slice(0, 25));

  const tags = (raw: string) => Object.fromEntries(raw.slice(1).split(';').map((p) => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1).replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\')]; }));
  // Twitch gives no colour to some names: one of a few, always the same for a name.
  const palette = ['#ff7a7a', '#7ab8ff', '#7affa0', '#ffd27a', '#c58aff', '#7af0ff', '#ff9ad5'];
  const colorFor = (who: string) => palette[[...who].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length];

  function add(line: Line) { lines = [...lines.slice(-59), line]; }

  $effect(() => {
    const room = name;
    lines = [];
    if (!room) { phase = 'off'; return; }
    let socket: WebSocket | null = null, retry: ReturnType<typeof setTimeout> | null = null, closed = false, wait = 2000;
    const connect = () => {
      phase = 'joining';
      socket = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
      socket.onopen = () => {
        socket!.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
        socket!.send('PASS SCHMOOPIIE');
        socket!.send(`NICK justinfan${Math.floor(10000 + Math.random() * 80000)}`);
        socket!.send(`JOIN #${room}`);
      };
      socket.onmessage = (e) => {
        for (const raw of String(e.data).split('\r\n')) {
          if (!raw) continue;
          if (raw.startsWith('PING')) { socket!.send('PONG :tmi.twitch.tv'); continue; }
          const m = /^(@\S+ )?:(\S+) (\S+) #\S+(?: :(.*))?$/.exec(raw);
          if (!m) continue;
          const [, rawTags, prefix, command, text = ''] = m;
          const tg = rawTags ? tags(rawTags.trim()) : {};
          if (command === 'JOIN') { phase = 'live'; wait = 2000; continue; }
          if (command === 'PRIVMSG') {
            const who = tg['display-name'] || prefix.split('!')[0];
            add({ id: tg.id || crypto.randomUUID(), who, color: tg.color || colorFor(who), text: text.replace(/^\u0001ACTION (.*)\u0001$/, '$1'), notice: false });
          } else if (command === 'USERNOTICE' && tg['system-msg']) {
            add({ id: tg.id || crypto.randomUUID(), who: '★', color: 'var(--accent)', text: tg['system-msg'] + (text ? ` · ${text}` : ''), notice: true });
          }
        }
      };
      socket.onclose = () => {
        if (closed) return;
        phase = 'lost';
        retry = setTimeout(connect, wait);
        wait = Math.min(wait * 2, 60_000);
      };
    };
    connect();
    return () => { closed = true; if (retry) clearTimeout(retry); socket?.close(); };
  });
</script>

<div class="chat">
  <span class="label"><Twitch size="1.1em" />{title || (name ? name : t('w_chat'))}
    {#if phase === 'live'}<span class="live">● {t('live')}</span>{:else if phase === 'joining' || phase === 'lost'}<span class="state">{t('connecting')}</span>{/if}
  </span>
  {#if !name}<Setup text={t('chatNoChannel')} section="layout" {t} />
  {:else}
    <div class="lines">
      {#each lines as l (l.id)}
        <p class:notice={l.notice}><b style:color={l.color}>{l.who}</b> {l.text}</p>
      {:else}<p class="note">{t(phase === 'live' ? 'chatQuiet' : 'connecting')}</p>{/each}
    </div>
  {/if}
</div>

<style>
  .chat { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 6px; }
  @container cell (max-height: 9rem) { .label { flex: none; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }
  .live { margin-left: auto; color: var(--danger); font-size: .8em; }
  .state { margin-left: auto; font-size: .8em; }
  /* The newest at the bottom; older lines go out of view at the top. */
  .lines { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; gap: 3px; }
  p { margin: 0; font-size: clamp(.8rem, 2.6cqmin, 1rem); line-height: 1.3; overflow-wrap: anywhere; flex: none; }
  p b { font-weight: 650; }
  .notice { background: color-mix(in srgb, var(--accent) 14%, transparent); border-radius: calc(8px * var(--round)); padding: 3px 8px; }
</style>
