import { houseReady } from '../../shared/house.ts';
import { newer } from '../../shared/update.ts';
import type { Practice } from './practice.ts';

/** In Spanish and in English. */
export type Words = [string, string];
/** One thing to do in a lesson. It ends with a tap on `at`, unless `done` or `watch` say otherwise. */
export interface Move {
  /** What lights up, and the only thing that can be touched meanwhile. */
  at: string; say: Words;
  how?: 'tap' | 'hold' | 'swipe' | 'slide' | 'bin' | 'middle' | 'order' | 'look';
  done?: (p: Practice) => boolean; /** Done when this changes. */ watch?: () => string;
  /** The part of it that counts, from 0 to 1. */ part?: (el: HTMLElement, p: Practice) => DOMRect;
}
export interface Lesson {
  id: string; chapter: number; /** The version it came with: who updates only gets the lessons of what is new. */ since: string; title: Words; /** Said once it is done: what it is for. */ ok: Words;
  page?: string; open?: (p: Practice) => void; moves: Move[]; /** Only inside the Android app. */ app?: boolean; /** Something of the app's own screens, drawn here. */ card?: 'wake' | 'update';
}
export interface Chapter { name: Words; icon: 'plug' | 'grid' | 'music' | 'work' | 'ai' | 'palette' | 'shield' }
export const chapters: Chapter[] = [
  { name: ['Conectar', 'Connect'], icon: 'plug' }, { name: ['Tu PC', 'Your PC'], icon: 'grid' }, { name: ['Música y juegos', 'Music and games'], icon: 'music' }, { name: ['Tu día y deportes', 'Your day and sports'], icon: 'work' },
  { name: ['Claude y avisos', 'Claude and alerts'], icon: 'ai' }, { name: ['Diseñar tu panel', 'Design your panel'], icon: 'palette' }, { name: ['Lo demás', 'The rest'], icon: 'shield' },
];

/** What someone new is shown; the rest waits, by topics. */
export const essential: [string, Words][] = [
  ['pages', ['Cambiar de sección', 'Change section']], ['buttons', ['Usar tus botones', 'Use your buttons']], ['volume', ['Volumen', 'Volume']], ['music', ['Música', 'Music']],
  ['desk', ['Ventanas', 'Windows']], ['add', ['Agregar un widget', 'Add a widget']], ['themes', ['Elegir un tema', 'Choose a theme']], ['settings', ['Llegar a Ajustes', 'Get to Settings']],
];

const cell = (type: string, css = '') => `.pager .cell[data-type="${type}"] ${css}`.trim();
/** On a calendar too small for its days this cannot be opened: its widget is shown instead. */
const small = (css: string) => `${cell('calendar', ':not(*)')}, ${css}`;
const there = (css: string) => !!document.body.querySelector(css);
const many = (css: string) => () => String(document.body.querySelectorAll(css).length);
const config = (tool: string) => () => void dispatchEvent(new CustomEvent('config-open', { detail: tool }));
const first = '0.1.0', now = '0.6.0', fresh = '0.8.0';

/** Every feature of the panel, each with something to do. A new feature brings its lesson here, with the version it comes in. */
const all: Lesson[] = [
  { id: 'connect', chapter: 0, since: first, app: true, title: ['Conecta tu PC', 'Connect your PC'], open: () => void dispatchEvent(new Event('phonedeck-pcs')),
    moves: [{ at: '.new-pc .systems button', say: ['Elige el sistema de tu PC.', 'Choose your PC’s system.'] }],
    ok: ['Escribe ese comando en la terminal de la PC, con los dos en la misma red. No se instala nada.', 'Type that command in the PC’s terminal, with both on the same network. Nothing is installed.'] },
  { id: 'computers', chapter: 0, since: '0.7.0', app: true, page: 'home', title: ['Varias computadoras', 'Several computers'],
    moves: [{ at: 'header .pcs', say: ['Toca el nombre de la PC, arriba.', 'Tap the PC’s name, at the top.'], done: () => there('.pcs-wheel .mid') }, { at: '.pcs-wheel', how: 'swipe', say: ['Desliza hasta la otra PC.', 'Swipe to the other PC.'], watch: () => document.querySelector<HTMLElement>('.pcs-wheel .mid')?.dataset.pc ?? '' }, { at: '.pcs-wheel .mid [data-act="see"]', say: ['Toca Ver para pasar a ella.', 'Tap View to change to it.'], watch: () => document.querySelector('header .host')?.textContent ?? '' }],
    ok: ['Desde su tarjeta también la enciendes o la desconectas. Si la tocas, puedes cambiarle el nombre o borrarla.', 'Its card also turns it on or disconnects it. Tap it to rename it or delete it.'] },
  { id: 'wake', chapter: 0, since: now, app: true, page: 'home', card: 'wake', title: ['Enciende la PC', 'Turn the PC on'],
    moves: [{ at: '.learn-card button', say: ['Tu PC está apagada. Toca Encender.', 'Your PC is off. Tap Turn on.'] }],
    ok: ['Sale en las PC recordadas, al abrir la app. La PC debe permitir que la enciendan por la red.', 'It shows on remembered PCs, when you open the app. The PC has to allow being turned on over the network.'] },

  { id: 'pages', chapter: 1, since: '0.7.0', page: 'home', title: ['Cambia de sección', 'Change section'],
    moves: [{ at: '.pager', how: 'swipe', say: ['Desliza el panel hacia la izquierda.', 'Swipe the panel to the left.'], watch: () => { const p = document.querySelector('.pager'); return p ? String(Math.round(p.scrollLeft / p.clientWidth)) : ''; } }, { at: 'nav button:not([aria-current])', say: ['También puedes tocar o deslizar los íconos de abajo.', 'You can also tap or slide the icons below.'] }],
    ok: ['Giran como un carrusel: después de la última vuelve la primera. El nombre está arriba, en el centro.', 'They turn like a carousel: after the last one comes the first. The name is at the top, in the middle.'] },
  { id: 'carousel', chapter: 1, since: '0.7.0', page: 'home', title: ['Tus secciones, en carrusel', 'Your sections, as a carousel'],
    moves: [{ at: '.where', say: ['Toca el nombre de la sección, arriba.', 'Tap the section’s name, at the top.'], done: () => there('.wheel .mid') }, { at: '.wheel', how: 'swipe', say: ['Desliza las tarjetas hacia la izquierda.', 'Swipe the cards to the left.'], watch: () => document.querySelector<HTMLElement>('.wheel .mid')?.dataset.sort ?? '' }, { at: '.pop [data-edit]', say: ['Toca Editar.', 'Tap Edit.'], done: () => there('.wheel.arranging') }],
    ok: ['Así agregas, mueves, borras y cambias el nombre de tus secciones, o editas sus widgets.', 'This is how you add, move, delete and rename your sections, or edit their widgets.'] },
  { id: 'home', chapter: 1, since: first, page: 'home', title: ['Lo importante, a la vista', 'What matters, in sight'],
    moves: [{ at: cell('now'), how: 'look', say: ['Esta tarjeta cambia sola: tu reunión, el juego, la música o el clima.', 'This card changes by itself: your meeting, the game, the music or the weather.'] }, { at: cell('glance'), how: 'look', say: ['Y aquí ves la hora y lo que sigue.', 'And here you see the time and what comes next.'] }],
    ok: ['Hay más: temperaturas, discos, red, procesos y prueba de velocidad.', 'There is more: temperatures, disks, network, processes and a speed test.'] },
  { id: 'clock', chapter: 1, since: '0.7.0', page: 'home', title: ['El reloj', 'The clock'],
    moves: [{ at: cell('glance', '.time'), say: ['Toca la hora.', 'Tap the time.'], done: () => there('.clockapp') }, { at: '.clockapp nav button:last-child', say: ['Abre Temporizadores.', 'Open Timers.'], done: () => there('.clockapp .quick') }, { at: '.clockapp .quick button:nth-child(2)', say: ['Empieza uno.', 'Start one.'], done: () => there('.clockapp .play') }],
    ok: ['También hay alarmas, hora de otras ciudades y cronómetro. Suenan aunque cierres la app.', 'There are alarms, other cities’ time and a stopwatch too. They ring even with the app closed.'] },
  { id: 'buttons', chapter: 1, since: '0.7.0', page: 'control', title: ['Botones', 'Buttons'],
    moves: [{ at: cell('buttons', '.wheel-of'), how: 'swipe', say: ['Desliza los botones hacia la izquierda para ver el otro grupo.', 'Swipe the buttons to the left to see the other group.'], watch: () => [...document.querySelectorAll<HTMLElement>(cell('buttons', '.tab[aria-selected="true"]'))].map((x) => x.dataset.tab).join() }, { at: cell('buttons', '.page:not([inert]) .keys button'), say: ['Ahora toca un botón.', 'Now tap a button.'] }],
    ok: ['En tu PC se abriría esa app. Toca el nombre del grupo para verlos todos; también puede salir uno solo al usar un programa.', 'On your PC that app would open. Tap the group’s name to see them all; one can also show by itself when you use a program.'] },
  { id: 'volume', chapter: 1, since: first, page: 'control', title: ['El volumen de cada app', 'The volume of each app'],
    moves: [{ at: cell('mixer', 'input[type="range"]'), how: 'slide', say: ['Mueve el volumen de una app.', 'Move the volume of an app.'] }],
    ok: ['Al tocar su ícono la silencias, y otra vez vuelve como estaba.', 'Tap its icon to mute it, and again to bring it back as it was.'] },
  { id: 'knob', chapter: 1, since: '0.7.0', page: 'control', title: ['La perilla', 'The knob'],
    moves: [{ at: cell('knob', '[role="slider"]'), say: ['Gírala con el dedo, por el borde.', 'Turn it with your finger, along its edge.'], how: 'slide', watch: () => document.querySelector(cell('knob', '[role="slider"]'))?.getAttribute('aria-valuenow') ?? '' }],
    ok: ['Al tocar el centro se silencia. Agrégala al editar, y elige volumen, una app, micrófono o brillo.', 'Tap the middle to mute. Add it when editing, and choose volume, an app, the microphone or brightness.'] },
  { id: 'microphone', chapter: 1, since: now, page: 'control', title: ['Cambia de micrófono', 'Change the microphone'],
    moves: [{ at: cell('mixer', '.device'), say: ['Toca el micrófono.', 'Tap the microphone.'], done: () => there('.pop .one') }, { at: '.pop .one[aria-pressed="false"]', say: ['Elige otro.', 'Choose another one.'] }],
    ok: ['Al lado eliges por dónde suena. También sirve en medio de una llamada.', 'Next to it you choose where sound comes out. It works during a call too.'] },
  { id: 'search', chapter: 1, since: first, page: 'home', title: ['Busca lo que sea', 'Find anything'],
    moves: [{ at: 'header .lens', say: ['Toca la lupa, arriba.', 'Tap the magnifier, at the top.'] }],
    ok: ['Encuentra apps y archivos de tu PC, o busca en la web. También puedes dictar.', 'It finds apps and files on your PC, or searches the web. You can dictate too.'] },
  { id: 'desk', chapter: 1, since: fresh, page: 'liveApp', title: ['Las ventanas de tu PC', 'Your PC’s windows'], open: (p) => p.unpin(),
    moves: [{ at: cell('windows', '.card'), say: ['Toca una ventana para verla en vivo.', 'Tap a window to see it live.'], done: () => there('.whole .bar') }, { at: '.whole .bar', how: 'look', say: ['Aquí la tocas y escribes como en la PC, la recortas o la traes al frente.', 'Here you touch it and type as on the PC, crop it or bring it to the front.'] }],
    ok: ['Desliza para ver las otras. Los botones de arriba la minimizan, la agrandan o la cierran.', 'Swipe to see the others. The buttons at the top minimize it, enlarge it or close it.'] },
  { id: 'live', chapter: 1, since: fresh, page: 'liveApp', title: ['Fija una ventana', 'Pin a window'], open: (p) => { p.state.saved = false; p.unpin(); },
    moves: [{ at: cell('windows', '.pin:not([aria-pressed])'), say: ['Toca el alfiler: la ventana se queda en vivo en tu panel.', 'Tap the pin: the window stays live on your panel.'], done: () => there(cell('windows', '.place canvas')) }, { at: cell('windows', '.place'), say: ['Ahora toca la ventana.', 'Now tap the window.'], done: () => there('.whole .bar') }, { at: '.whole .bar .say[aria-pressed]', say: ['Activa Tocar.', 'Turn on Touch.'], done: () => there('.whole.touching') },
      { at: '.whole .picture', say: ['Ahora toca Guardar, dentro de la ventana.', 'Now tap Save, inside the window.'], done: (p) => p.state.saved, part: (el, p) => {
        const r = el.getBoundingClientRect(), w = Math.min(r.width, r.height * 16 / 9), h = w * 9 / 16, x = r.left + (r.width - w) / 2, y = r.top + (r.height - h) / 2;
        return new DOMRect(x + p.button.x * w, y + p.button.y * h, p.button.w * w, p.button.h * h);
      } }],
    ok: ['Con Escribir le mandas texto y con dos dedos la acercas. El alfiler otra vez, y vuelven todas. Solo en Windows.', 'Write sends it text and two fingers zoom in. The pin again, and they all come back. Windows only.'] },

  { id: 'music', chapter: 2, since: first, page: 'music', title: ['Tu música', 'Your music'],
    moves: [{ at: cell('media', '.transport .main'), say: ['Toca el botón de pausa.', 'Tap the pause button.'] }, { at: cell('media', '.cover'), say: ['Ahora toca la carátula.', 'Now tap the cover.'], done: () => there('.music[role="dialog"]') }],
    ok: ['A pantalla completa ves la letra, o el visualizer si la canción no la tiene.', 'Full screen shows the lyrics, or the visualizer if the song has none.'] },
  { id: 'styles', chapter: 2, since: fresh, page: 'music', title: ['Tu visualizer', 'Your visualizer'],
    moves: [{ at: cell('media', '.cover'), say: ['Toca la carátula.', 'Tap the cover.'], done: () => there('.music[role="dialog"]') }, { at: '.music .views button:nth-child(2)', say: ['Elige Visualizer.', 'Choose Visualizer.'], done: () => there('.music .brush') }, { at: '.music .brush', say: ['Toca el pincel.', 'Tap the brush.'], done: () => there('.pop .styles') }, { at: '.pop .styles .look[aria-pressed="false"]', say: ['Toca otro estilo.', 'Tap another style.'] }],
    ok: ['Hay ocho estilos. El que elijas se queda. En Volumen, al lado, subes o bajas cada app.', 'There are eight styles. The one you choose stays. In Volume, beside it, you turn each app up or down.'] },
  { id: 'player', chapter: 2, since: fresh, page: 'music', title: ['Tu música en grande', 'Your music, large'], open: config('editor'),
    moves: [{ at: '.editor .screens .cell[data-type="media"]', say: ['Toca el widget de música.', 'Tap the music widget.'], done: () => there('.edits') }, { at: '.edits .act.go', say: ['Toca Personalizar.', 'Tap Customize.'], done: () => there('.pop [data-tab="form"]') }, { at: '.pop [data-tab="form"]', say: ['Toca Estilo.', 'Tap Style.'], done: () => there('.pop [data-look="vinyl"]') }, { at: '.pop [data-look="vinyl"]', say: ['Elige Vinilo.', 'Choose Vinyl.'] }],
    ok: ['Hay cuatro: Completo, Carátula, Escenario y Vinilo. Si ocupa toda la sección, su carátula es el fondo de la app.', 'There are four: Complete, Cover, Stage and Vinyl. If it fills the section, its cover is the background of the app.'] },
  { id: 'games', chapter: 2, since: first, page: 'games', title: ['Tus juegos', 'Your games'],
    moves: [{ at: `.pop .stores:not(:last-child) button[aria-pressed="false"], ${cell('games', '.which')}, ${cell('games', '.stores button[aria-pressed="false"]')}`, say: ['Muestra solo los de una tienda.', 'Show only those of one store.'],
      done: () => there('.which.on') || there('.stores button[aria-pressed="true"]:not(:first-child)') }, { at: cell('games', '.box'), say: ['Toca un juego para abrirlo en la PC.', 'Tap a game to open it on the PC.'] }],
    ok: ['Si lo mantienes pulsado, le pones tu propia imagen. Mientras juegas ves los FPS, Discord, Twitch y OBS.', 'Hold one to give it your own picture. While you play you see the FPS, Discord, Twitch and OBS.'] },
  { id: 'gamelook', chapter: 2, since: fresh, page: 'games', title: ['El estilo de tus juegos', 'The style of your games'], open: config('editor'),
    moves: [{ at: '.editor .screens .cell[data-type="games"]', say: ['Toca el widget de juegos.', 'Tap the games widget.'], done: () => there('.edits') }, { at: '.edits .act.go', say: ['Toca Personalizar.', 'Tap Customize.'], done: () => there('.pop [data-tab="form"]') }, { at: '.pop [data-tab="form"]', say: ['Toca Estilo.', 'Tap Style.'], done: () => there('.pop [data-look="carousel"]') }, { at: '.pop [data-look="carousel"]', say: ['Elige Carrusel.', 'Choose Carousel.'] }, { at: '.pop [data-tab="art"]', say: ['Toca Imágenes.', 'Tap Pictures.'], done: () => there('.gamepics') }],
    ok: ['Aquí le pones tu imagen a cada juego, también desde la PC. «Jugando ahora» tiene sus propios estilos.', 'Here you give each game your own picture, from the PC too. “Playing now” has styles of its own.'] },

  { id: 'calendar', chapter: 3, since: now, page: 'myday', title: ['Tu calendario', 'Your calendar'],
    moves: [{ at: cell('calendar', '.d.has'), say: ['Toca un día que tenga puntos.', 'Tap a day with dots.'] }],
    ok: ['Ves todo lo de ese día. Tu calendario se agrega en Ajustes, en la PC.', 'You see everything on that day. Add your calendar in Settings, on the PC.'] },
  { id: 'meeting', chapter: 3, since: first, page: 'myday', title: ['Reuniones', 'Meetings'], open: (p) => { p.state.call = false; },
    moves: [{ at: cell('meeting', '.go'), say: ['Toca Unirse en la PC.', 'Tap Join on the PC.'], done: () => there('.pager .cell[data-type="meeting"] .keys') }, { at: cell('meeting', '.keys button:first-child'), say: ['Ya estás dentro. Silencia tu micrófono.', 'You are in. Mute your microphone.'] }],
    ok: ['También tienes la cámara, levantar la mano, colgar y tomar notas. Los controles de llamada son de Windows.', 'You also have the camera, raise hand, hang up and notes. Call controls are for Windows.'] },
  { id: 'news', chapter: 3, since: first, page: 'catchup', title: ['Noticias y más', 'News and more'],
    moves: [{ at: `${cell('news', '.line')}, ${cell('news', '.over')}, ${cell('news', '.card')}`, say: ['Toca una noticia.', 'Tap a story.'] }],
    ok: ['Se abre en la PC. También hay mercado, paquetes, tareas, traductor, pomodoro, fotos y Google Home.', 'It opens on the PC. There is also market, packages, tasks, translator, pomodoro, photos and Google Home.'] },

  { id: 'sports', chapter: 3, since: fresh, page: 'sports', title: ['Mis favoritos', 'My favourites'],
    moves: [{ at: cell('sports', '.add'), say: ['Toca la estrella.', 'Tap the star.'], done: () => there('.back .teams .pick') }, { at: '.back .teams .pick[aria-pressed="false"]', say: ['Toca un escudo para seguirlo. Abajo quedan los tuyos.', 'Tap a crest to follow it. Yours stay below.'], watch: () => String(document.querySelectorAll('.back .mine-one').length) }, { at: '.back [data-ready]', say: ['Toca Listo.', 'Tap Done.'], done: () => there('.back .two .go') }, { at: '.back .two .go', say: ['Tú decides si sus partidos van a tu calendario. Toca Sí.', 'You decide if their matches go on your calendar. Tap Yes.'], done: () => !there('.back .two .go') }],
    ok: ['Están por deporte y liga, o los buscas por su nombre. También hay peleadores, tenistas y pilotos.', 'They are by sport and league, or search by name. There are fighters, tennis players and drivers too.'] },
  { id: 'team', chapter: 3, since: fresh, page: 'sports', title: ['Todo lo de un favorito', 'All about a favourite'],
    moves: [{ at: cell('sports', '.fan:not(.twin)'), say: ['Cada favorito tiene su tarjeta. Toca una.', 'Each favourite has its card. Tap one.'], done: () => there('.fanpage') }, { at: '.fanpage [data-turn="1"]', say: ['Sus resultados, lo de ahora y lo que viene. Con la flecha pasas al siguiente.', 'Its results, what is on and what comes next. The arrow goes to the next one.'], watch: () => document.querySelector<HTMLElement>('.fanpage')?.dataset.who ?? '' }],
    ok: ['En la campana eliges sus avisos. Arriba filtras por torneo, y desde su lugar en la tabla la ves completa.', 'The bell chooses its alerts. Filter by competition at the top, and tap its place to see the whole table.'] },
  { id: 'result', chapter: 3, since: fresh, page: 'myday', title: ['Un partido por dentro', 'Inside a match'],
    moves: [{ at: cell('calendar', '.d.played'), say: ['Toca este día: aquí jugó uno de tus favoritos.', 'Tap this day: one of your favourites played.'], done: () => there('.pop .match') }, { at: small('.pop .match'), say: ['Toca el partido.', 'Tap the match.'], done: () => there('.matchfull') }, { at: small('.matchfull nav button:nth-child(3)'), say: ['Arriba están sus partes: toca Estadísticas.', 'Its parts are at the top: tap Statistics.'] }, { at: small('.matchfull nav button:nth-child(4)'), say: ['Y quiénes jugaron, en la cancha.', 'And who played, on the pitch.'] }],
    ok: ['Con el dedo pasas de una parte a otra: minuto a minuto, tabla, últimos partidos. En LoL y Dota ves lo que hizo cada jugador.', 'Swipe to go from one part to the next: play by play, table, last matches. In LoL and Dota you see what each player did.'] },
  { id: 'score', chapter: 3, since: fresh, page: 'home', title: ['El marcador, siempre a la vista', 'The score, always in sight'], open: (p) => p.wear({ score: true }),
    moves: [{ at: '.score', say: ['Tu favorito está jugando. Toca el marcador.', 'Your favourite is playing. Tap the score.'], done: () => there('.matchfull') }],
    ok: ['Sale solo mientras juega, estés donde estés, y avisa cada gol. Se apaga en Ajustes.', 'It shows only while they play, wherever you are, and tells each goal. Turn it off in Settings.'] },
  { id: 'sportsapp', chapter: 3, since: fresh, page: 'home', title: ['Deportes en toda la pantalla', 'Sports on the whole screen'], open: (p) => p.wear({ score: true }),
    moves: [{ at: '.score', how: 'hold', say: ['Mantén pulsado el marcador.', 'Hold the score.'], done: () => there('.sportsapp') }, { at: '.sportsapp [data-tab="mine"]', say: ['Es lo de hoy, de todos los deportes. Toca Mis favoritos.', 'This is today, in every sport. Tap My favourites.'], done: () => there('.sportsapp [data-tab="mine"][aria-selected="true"]') }, { at: '.sportsapp [data-tab="table"]', say: ['Cada uno con lo suyo. Ahora toca Tablas.', 'Each one with its own. Now tap Tables.'], done: () => there('.sportsapp .row') }],
    ok: ['También se abre tocando el título del widget, o buscando Deportes.', 'Tapping the title of the widget opens it too, or searching for Sports.'] },
  { id: 'parcels', chapter: 3, since: fresh, page: 'parcels', title: ['Tus paquetes', 'Your packages'],
    moves: [{ at: cell('parcels', '.item:first-child .open'), say: ['Toca un paquete.', 'Tap a package.'], done: () => there('.pop .about') }, { at: '.pop .actions .primary', say: ['¿Ya lo tienes? Toca Ya llegó.', 'Got it? Tap It’s here.'], done: () => !there('.pop .about') }],
    ok: ['Le pones fecha y nota, y te avisa el día que llega. Los que llegaron se borran solos a los 7 días.', 'Give it a date and a note, and it tells you the day it comes. Those that arrived go by themselves after 7 days.'] },
  { id: 'chat', chapter: 4, since: first, page: 'ai', title: ['Habla con Claude', 'Talk to Claude'],
    moves: [{ at: cell('ask', '.open'), say: ['Toca la tarjeta de Claude.', 'Tap the Claude card.'] }],
    ok: ['Le escribes o le dictas. En esta sección ves también tus límites y tu consumo. Se activa en Ajustes, en la PC.', 'Type or dictate. This section also shows your limits and usage. Turn it on in Settings, on the PC.'] },
  { id: 'approve', chapter: 4, since: first, page: 'ai', title: ['Responde a Claude', 'Answer Claude'], open: (p) => p.ask(),
    moves: [{ at: '.pager .permission .yes', say: ['Claude quiere cambiar un archivo. Toca Permitir.', 'Claude wants to change a file. Tap Allow.'] }],
    ok: ['Sigue trabajando sin que vayas a la PC. Sus preguntas y planes se responden igual.', 'It goes on without you going to the PC. Its questions and plans are answered the same way.'] },
  { id: 'call', chapter: 4, since: fresh, page: 'home', title: ['Te están llamando', 'Someone is calling'], open: (p) => p.ring(),
    moves: [{ at: '.calling [data-act="silence"]', say: ['Una llamada llega a tu PC. Toca Silenciar.', 'A call comes to your PC. Tap Silence.'], done: () => there('.calling [data-act="silence"]:disabled') }, { at: '.calling [data-act="answer"]', say: ['Ahora toca Contestar.', 'Now tap Answer.'], done: () => !there('.calling') }],
    ok: ['Contesta en la PC, de Teams, WhatsApp y más. Donde no se puede desde aquí, abre la app en la PC.', 'It answers on the PC: Teams, WhatsApp and more. Where that is not possible, it opens the app there.'] },
  { id: 'messages', chapter: 4, since: fresh, title: ['Mensajes en el panel', 'Messages on the panel'], open: config('settings:notices'),
    moves: [{ at: '.sheet [data-apps] button', say: ['Elige una app: sus mensajes saldrán en tu panel.', 'Choose an app: its messages will show on your panel.'], done: () => there('.sheet [data-apps] button[aria-pressed="true"]') }],
    ok: ['No se instala nada en la PC. Por ahora es para Windows, que debe dejar leer las notificaciones.', 'Nothing is installed on the PC. For now it is for Windows, which has to allow reading notifications.'] },
  { id: 'quiet', chapter: 4, since: fresh, page: 'home', title: ['No molestar', 'Do not disturb'], open: () => void dispatchEvent(new Event('quiet-open')),
    moves: [{ at: '.pop .spans button:nth-child(2)', say: ['Toca 1 hora.', 'Tap 1 hour.'], done: () => there('.pop .spans button:nth-child(2)[aria-pressed="true"]') }, { at: '.pop .two section:first-child', how: 'look', say: ['También se enciende solo: al jugar, en reunión o de noche.', 'It can turn on by itself: playing, in a meeting or at night.'] }],
    ok: ['Está en Tus PC y en Ajustes. Las alarmas siempre suenan.', 'It is in Your PCs and in Settings. Alarms always ring.'] },
  { id: 'notices', chapter: 4, since: first, page: 'home', title: ['Los avisos', 'Alerts'], open: (p) => p.tell(),
    moves: [{ at: '.notice .body', say: ['Toca el aviso para quitarlo.', 'Tap the alert to dismiss it.'] }],
    ok: ['También se quita deslizándolo. Con el celular en otra app te llegan como notificación.', 'Swiping it away works too. While you use another app they arrive as notifications.'] },

  { id: 'house', chapter: 5, since: fresh, page: 'house', title: ['Tu casa', 'Your house'],
    moves: [{ at: cell('house', '[data-thing]'), say: ['Toca esta luz para apagarla.', 'Tap this light to turn it off.'] }, { at: cell('house', '[data-thing="climate.living"]'), how: 'look', say: ['Cada cosa trae lo suyo: brillo, temperatura, subir y bajar…', 'Each thing has its own controls: brightness, temperature, up and down…'] }],
    ok: ['Necesitas Home Assistant. En Ajustes lo conectas y eliges qué controlar; puertas y alarmas piden confirmar.', 'You need Home Assistant. Connect it and choose what to control in Settings; doors and alarms ask to confirm.'] },
  { id: 'edit', chapter: 5, since: first, page: 'home', title: ['Edita tu panel', 'Edit your panel'],
    moves: [{ at: cell('weather'), how: 'hold', say: ['Mantén pulsado este widget.', 'Hold this widget.'], done: () => there('.editor') }, { at: '.editor .screens .cell[data-type="weather"]', how: 'bin', say: ['Arrástralo hasta la papelera, abajo en el centro.', 'Drag it to the bin, bottom centre.'], watch: many('.editor .screens .cell[data-type="weather"]') }],
    ok: ['Así también se mueven. Con Deshacer vuelve, y nada cambia hasta que tocas Guardar.', 'That is how they move too. Undo brings it back, and nothing changes until you tap Save.'] },
  { id: 'add', chapter: 5, since: '0.7.0', page: 'home', title: ['Agrega widgets', 'Add widgets'], open: config('editor'),
    moves: [{ at: '.editor .plus', say: ['Toca el +, abajo.', 'Tap the +, at the bottom.'], done: () => there('.pop .ways') }, { at: '.pop [data-way="widget"]', say: ['Elige Widget.', 'Choose Widget.'], done: () => there('.pop .offer') }, { at: '.pop .offer .show', say: ['Toca el que más te guste.', 'Tap the one you like best.'] }],
    ok: ['Búscalos por nombre o por tema. También puedes arrastrar uno hasta su lugar.', 'Search by name or topic. You can also drag one to its place.'] },
  { id: 'around', chapter: 5, since: '0.7.0', page: 'home', title: ['Muévete mientras editas', 'Get around while editing'], open: config('editor'),
    moves: [{ at: '.editor nav .row button:nth-child(2)', say: ['Toca otra sección, abajo.', 'Tap another section, below.'], done: () => there('.editor nav .row button:nth-child(2)[aria-current]') }, { at: '.editor nav .row [aria-current]', say: ['Ahora toca su nombre.', 'Now tap its name.'], done: () => there('.pop .icons') }],
    ok: ['Ahí cambias su nombre y su ícono, o conviertes una pantalla en sección. Las flechas pasan de pantalla.', 'There you change its name and icon, or turn a screen into a section. The arrows change screen.'] },
  { id: 'join', chapter: 5, since: '0.7.0', page: 'home', title: ['Junta dos widgets', 'Join two widgets'], open: config('editor'),
    moves: [{ at: '.editor .screens .cell[data-type="glance"]', say: ['Toca este widget.', 'Tap this widget.'], done: () => there('.edits') }, { at: '.edits .act[data-join]', say: ['Toca Juntar con otro.', 'Tap Join with another.'], done: () => there('.edits .ask') }, { at: '.editor .screens .cell[data-type="weather"]', say: ['Ahora toca el otro.', 'Now tap the other one.'], done: () => there('.editor .screens .cell[data-type="stack"]') }],
    ok: ['Los dos quedan en el mismo lugar y pasas de uno a otro deslizando.', 'Both share one place, and you go from one to the other by swiping.'] },
  { id: 'size', chapter: 5, since: '0.7.0', page: 'home', title: ['Cambia su tamaño', 'Change its size'], open: config('editor'),
    moves: [{ at: '.editor .screens .cell[data-type="glance"]', say: ['Toca este widget.', 'Tap this widget.'], done: () => there('.edits') }, { at: '.edits .act.go', say: ['Toca Personalizar.', 'Tap Customize.'], done: () => there('.pop [data-size]') },
      { at: '.pop [data-size][aria-pressed="false"]:not([data-size="tiny"])', say: ['Toca otro tamaño y míralo cambiar en tu sección.', 'Tap another size and watch it change in your section.'], watch: () => document.querySelector('.pop .said .now')?.textContent ?? '' }],
    ok: ['También lo estiras desde cualquier lado: los de al lado se encogen, o crecen si lo achicas.', 'You can also stretch it from any side: those beside it shrink, or grow if you make it smaller.'] },
  { id: 'sections', chapter: 5, since: fresh, title: ['Crea una sección', 'Make a section'], open: config('pages'),
    moves: [{ at: '.sheet .foot > .soft:first-child', say: ['Toca Agregar una sección.', 'Tap Add a section.'], done: () => there('.pop .starts') }, { at: '.pop [data-way="pg_work"]', say: ['Elige con qué empieza: Trabajo.', 'Choose what it starts with: Work.'], done: () => there('.pop [data-way="pg_work"][aria-pressed="true"]') }, { at: '.pop [data-done]', say: ['Así queda. Toca Crear sección.', 'This is how it looks. Tap Create section.'], done: () => !there('.pop .starts') }],
    ok: ['Ahí mismo le pones nombre e ícono, o copias una tuya. En «Ver todas» hay muchas más, y las que guardaste.', 'Name it and choose its icon right there, or copy one of yours. “See all” has many more, and the ones you kept.'] },
  { id: 'base', chapter: 5, since: fresh, title: ['Restaura tu diseño', 'Restore your design'], open: config('pages'),
    moves: [{ at: '.sheet .foot > [data-restore]', say: ['Toca Restaurar.', 'Tap Restore.'], done: () => there('.pop .both') }, { at: '.pop .track', how: 'look', say: ['Pasa con el dedo por cada sección: ves cómo está y cómo quedaría.', 'Swipe through each section: see how it is and how it would be.'] }, { at: '.pop .end .go', say: ['Toca Restaurar todo.', 'Tap Restore all.'], done: () => !there('.pop .both') }],
    ok: ['Arriba eliges el base o uno de los tres anteriores. También puedes restaurar una sola sección.', 'At the top you choose the base or one of the last three. You can also restore a single section.'] },
  { id: 'order', chapter: 5, since: '0.7.0', page: 'home', title: ['Ordena tus secciones', 'Sort your sections'],
    moves: [{ at: 'nav button:not([aria-current])', how: 'order', say: ['Mantén pulsado un ícono de abajo y muévelo a otro lugar.', 'Hold an icon below and move it to another place.'], watch: () => [...document.querySelectorAll('nav button')].map((b) => b.getAttribute('aria-label')).join() }],
    ok: ['Se guarda al soltarlo. Con el candado puesto no se mueve nada.', 'It is saved when you drop it. With the panel locked nothing moves.'] },
  { id: 'drop', chapter: 5, since: '0.7.0', page: 'home', title: ['Borra una sección', 'Delete a section'],
    moves: [{ at: 'nav button:not([aria-current])', how: 'middle', say: ['Mantén pulsado un ícono de abajo y llévalo a la papelera del centro.', 'Hold an icon below and take it to the bin in the middle.'], watch: many('nav button') }],
    ok: ['Se borra la sección completa. Con Deshacer vuelve como estaba.', 'The whole section is deleted. Undo brings it back as it was.'] },
  { id: 'gallery', chapter: 5, since: first, title: ['Tus botones', 'Your buttons'], open: config('buttons'),
    moves: [{ at: '.pop .keys .add', say: ['Toca Agregar.', 'Tap Add.'], done: () => there('.offers .offer') }, { at: '.offers .offer button', say: ['Toca uno para agregarlo.', 'Tap one to add it.'], done: () => there('.offers .offer.on') }],
    ok: ['Hay apps, acciones, páginas web y grupos ya hechos. También se ordenan y se borran arrastrando.', 'There are apps, actions, web pages and ready-made groups. Drag to sort or delete them too.'] },
  { id: 'themes', chapter: 5, since: first, title: ['Temas', 'Themes'], open: config('themes'),
    moves: [{ at: '.grid-themes .theme:not(.on) .choose', say: ['Toca uno para probarlo.', 'Tap one to try it.'], done: () => there('.bar[role="dialog"] .go') }, { at: '.bar[role="dialog"] .go', say: ['¿Te gusta? Toca para usarlo.', 'Like it? Tap to use it.'] }],
    ok: ['Con el lápiz cambias cualquiera, y puedes usar uno de día y otro de noche.', 'The pencil changes any of them, and you can use one by day and another by night.'] },
  { id: 'song', chapter: 5, since: fresh, page: 'home', title: ['Los colores de la canción', 'The colours of the song'], open: (p) => p.wear({ theme: 'cover' }),
    moves: [{ at: 'header .mini, .cell[data-type="media"]', how: 'look', say: ['Con el tema Canción, la carátula queda de fondo y tu panel toma sus colores.', 'With the Song theme, the cover goes behind and your panel takes its colours.'] }],
    ok: ['Cambia con cada canción. Sin música vuelve a tu tema de antes. Está en Temas.', 'It changes with each song. Without music it goes back to your theme from before. It is in Themes.'] },
  { id: 'maker', chapter: 5, since: '0.7.0', title: ['Crea tu tema', 'Make your theme'], open: config('themes'),
    moves: [{ at: '.grid-themes .new', say: ['Toca Crear tema.', 'Tap Create theme.'], done: () => there('.theme-maker') }, { at: '.theme-maker [data-tab="photo"]', say: ['Puede ser sólido, difuminado o de una imagen. Toca Imagen.', 'It can be solid, blurred or from an image. Tap Image.'] }],
    ok: ['Eliges una foto y su fondo y sus colores pasan a tu panel. La foto no sale de tu Phone Deck.', 'Pick a photo, and its background and colours become your panel. The photo stays on your Phone Deck.'] },
  { id: 'settings', chapter: 5, since: fresh, page: 'home', title: ['Todos los Ajustes, en una página', 'All the Settings, on one page'],
    moves: [{ at: '.where', say: ['Toca el nombre de la sección, arriba.', 'Tap the section’s name, at the top.'], done: () => there('.pop .tool') }, { at: '.pop .tool:not([data-edit])', say: ['Toca Ajustes. En la app también están en Tus PC.', 'Tap Settings. In the app they are in Your PCs too.'], done: () => there('.sheet .doors') }, { at: '.sheet .doors', how: 'look', say: ['Arriba está lo que más se cambia. El resto lo ves deslizando: idioma, pantalla, avisos y alertas.', 'What is changed most is at the top. Slide for the rest: language, screen, notifications and alerts.'] }],
    ok: ['Cada PC puede tener su propio diseño, y todo se guarda en tu celular.', 'Each PC can have its own design, and everything is kept on your phone.'] },
  { id: 'onpc', chapter: 5, since: '0.7.0', title: ['Más cómodo en la PC', 'Easier on the PC'], open: config('settings:system'),
    moves: [{ at: '.sheet [data-onpc]', say: ['Toca Más ajustes en la PC.', 'Tap More settings on the PC.'] }],
    ok: ['En su navegador sale tu celular en grande: tocas cualquier parte y la cambias. Se guarda solo.', 'Its browser shows your phone, large: touch any part to change it. It saves by itself.'] },

  { id: 'profiles', chapter: 6, since: first, page: 'desk', title: ['Perfiles', 'Profiles'],
    moves: [{ at: cell('profiles', '.tile[aria-pressed="false"]'), say: ['Toca un perfil.', 'Tap a profile.'] }],
    ok: ['Cambia de un toque el volumen, el brillo, las apps y la sección. Al lado hay un temporizador para apagar la PC.', 'One tap changes volume, brightness, apps and section. There is also a timer to shut the PC down.'] },
  { id: 'lock', chapter: 6, since: first, app: true, page: 'home', title: ['Bloquea el panel', 'Lock the panel'], open: (p) => { p.state.locked = false; },
    moves: [{ at: 'header .lock', say: ['Toca el candado, arriba.', 'Tap the lock, at the top.'], done: (p) => p.state.locked }, { at: 'header .lock', how: 'hold', say: ['Para quitarlo, mantenlo pulsado.', 'To undo it, hold it.'], done: (p) => !p.state.locked }],
    ok: ['Evita toques por accidente. Si nadie toca el panel un rato, aparece un reloj grande.', 'It prevents accidental touches. If nobody touches the panel for a while, a large clock appears.'] },
  { id: 'quit', chapter: 6, since: fresh, app: true, page: 'home', title: ['Salir de la app', 'Leave the app'], open: () => void dispatchEvent(new CustomEvent('panel-open', { detail: 'pcs' })),
    moves: [{ at: '.pop [data-act="exit"]', how: 'look', say: ['En Tus PC está Salir de la app: desconecta las PC y cierra la app.', 'Your PCs has Leave the app: it disconnects the PCs and closes the app.'] }],
    ok: ['Tus alarmas y temporizadores siguen sonando a su hora.', 'Your alarms and timers still ring on time.'] },
  { id: 'updates', chapter: 6, since: now, app: true, page: 'home', card: 'update', title: ['Versiones nuevas', 'New versions'],
    moves: [{ at: '.learn-card button', say: ['Así te avisará la app. Toca Actualizar.', 'This is how the app will tell you. Tap Update.'] }],
    ok: ['Se descarga aquí mismo y Android te pide confirmar. Después verás solo las funciones nuevas.', 'It downloads right here and Android asks you to confirm. Then you only see the new features.'] },
  { id: 'look', chapter: 6, since: '0.7.0', title: ['Busca una actualización', 'Check for updates'], open: config('settings:system'),
    moves: [{ at: '.sheet .row.version button', say: ['Toca Buscar actualización.', 'Tap Check for updates.'] }],
    ok: ['Te dice al momento si hay una versión nueva. Phone Deck también busca solo cada 6 horas.', 'It tells you right away if there is a new version. Phone Deck also checks by itself every 6 hours.'] },
  { id: 'help', chapter: 6, since: first, title: ['Copia y ayuda', 'Backup and help'], open: config('settings:system'),
    moves: [{ at: '.sheet .row.again', how: 'look', say: ['Con Ver el tutorial lo repites cuando quieras.', 'See the tutorial repeats this whenever you like.'] }],
    ok: ['Al lado guardas una copia de tu diseño. Si algo falla, usa Reportar un problema, justo debajo.', 'Next to it you save a copy of your design. If something fails, use Report a problem, right below.'] },
];
export const lessons = all.filter((l) => houseReady || l.id !== 'house');

/** The lessons for someone who had that version; '' for someone new, who gets all of them. */
export const lessonsSince = (had: string, app: boolean): Lesson[] => lessons.filter((l) => (app || !l.app) && (!had || newer(l.since, had)));
