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
  { name: ['Conectar', 'Connect'], icon: 'plug' }, { name: ['El panel', 'The panel'], icon: 'grid' }, { name: ['Música y juegos', 'Music and games'], icon: 'music' }, { name: ['Trabajo', 'Work'], icon: 'work' },
  { name: ['Claude y avisos', 'Claude and alerts'], icon: 'ai' }, { name: ['A tu gusto', 'Make it yours'], icon: 'palette' }, { name: ['Lo demás', 'The rest'], icon: 'shield' },
];

const cell = (type: string, css = '') => `.pager .cell[data-type="${type}"] ${css}`.trim();
/** On a calendar too small for its days this cannot be opened: its widget is shown instead. */
const small = (css: string) => `${cell('calendar', ':not(*)')}, ${css}`;
const there = (css: string) => !!document.body.querySelector(css);
const many = (css: string) => () => String(document.body.querySelectorAll(css).length);
const config = (tool: string) => () => void dispatchEvent(new CustomEvent('config-open', { detail: tool }));
const first = '0.1.0', now = '0.6.0';

/** Every feature of the panel, each with something to do. A new feature brings its lesson here, with the version it comes in. */
export const lessons: Lesson[] = [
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
    moves: [{ at: cell('now'), how: 'look', say: ['Esta tarjeta cambia sola: tu reunión, el juego, la música o el clima.', 'This card changes by itself: your meeting, the game, the music or the weather.'] }, { at: cell('vitals'), how: 'look', say: ['Y aquí ves cómo va tu PC.', 'And here is how your PC is doing.'] }],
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

  { id: 'music', chapter: 2, since: first, page: 'music', title: ['Tu música', 'Your music'],
    moves: [{ at: cell('media', '.controls .main'), say: ['Toca el botón de pausa.', 'Tap the pause button.'] }, { at: cell('media', '.cover'), say: ['Ahora toca la carátula.', 'Now tap the cover.'], done: () => there('.music[role="dialog"]') }],
    ok: ['A pantalla completa ves la letra, o el visualizer si la canción no la tiene.', 'Full screen shows the lyrics, or the visualizer if the song has none.'] },
  { id: 'games', chapter: 2, since: first, page: 'games', title: ['Tus juegos', 'Your games'],
    moves: [{ at: `.pop .stores:not(:last-child) button[aria-pressed="false"], ${cell('games', '.which')}, ${cell('games', '.stores button[aria-pressed="false"]')}`, say: ['Muestra solo los de una tienda.', 'Show only those of one store.'],
      done: () => there('.which.on') || there('.stores button[aria-pressed="true"]:not(:first-child)') }, { at: cell('games', '.box'), say: ['Toca un juego para abrirlo en la PC.', 'Tap a game to open it on the PC.'] }],
    ok: ['Si lo mantienes pulsado, le pones tu propia imagen. Mientras juegas ves los FPS, Discord, Twitch y OBS.', 'Hold one to give it your own picture. While you play you see the FPS, Discord, Twitch and OBS.'] },

  { id: 'calendar', chapter: 3, since: now, page: 'calendar', title: ['Tu calendario', 'Your calendar'],
    moves: [{ at: cell('calendar', '.d.has'), say: ['Toca un día que tenga puntos.', 'Tap a day with dots.'] }],
    ok: ['Ves todo lo de ese día. Tu calendario se agrega en Ajustes, en la PC.', 'You see everything on that day. Add your calendar in Settings, on the PC.'] },
  { id: 'meeting', chapter: 3, since: first, page: 'calendar', title: ['Reuniones', 'Meetings'], open: (p) => { p.state.call = false; },
    moves: [{ at: cell('meeting', '.go'), say: ['Toca Unirse en la PC.', 'Tap Join on the PC.'], done: () => there('.pager .cell[data-type="meeting"] .keys') }, { at: cell('meeting', '.keys button:first-child'), say: ['Ya estás dentro. Silencia tu micrófono.', 'You are in. Mute your microphone.'] }],
    ok: ['También tienes la cámara, levantar la mano, colgar y tomar notas. Los controles de llamada son de Windows.', 'You also have the camera, raise hand, hang up and notes. Call controls are for Windows.'] },
  { id: 'desk', chapter: 3, since: first, page: 'desk', title: ['Lo que tienes abierto', 'What you have open'],
    moves: [{ at: cell('windows', '.card'), say: ['Toca una ventana de tu PC.', 'Tap a window of your PC.'] }],
    ok: ['La pones al frente, la minimizas o la cierras. En esta sección también están el portapapeles, los archivos y las notas.', 'Bring it to the front, minimize it or close it. This section also has the clipboard, files and notes.'] },
  { id: 'live', chapter: 3, since: now, page: 'liveApp', title: ['Una app en vivo', 'A live app'], open: (p) => { p.state.saved = false; },
    moves: [{ at: cell('app', '.place'), say: ['Esta es una ventana de tu PC. Tócala.', 'This is a window of your PC. Tap it.'], done: () => there('.whole .bar') }, { at: '.whole .bar .say[aria-pressed]', say: ['Activa Tocar.', 'Turn on Touch.'], done: () => there('.whole.touching') },
      { at: '.whole .picture', say: ['Ahora toca Guardar, dentro de la ventana.', 'Now tap Save, inside the window.'], done: (p) => p.state.saved, part: (el, p) => {
        const r = el.getBoundingClientRect(), w = Math.min(r.width, r.height * 16 / 9), h = w * 9 / 16, x = r.left + (r.width - w) / 2, y = r.top + (r.height - h) / 2;
        return new DOMRect(x + p.button.x * w, y + p.button.y * h, p.button.w * w, p.button.h * h);
      } }],
    ok: ['Con Escribir le mandas texto, con dos dedos la acercas y con Detener la paras. Solo en Windows.', 'Write sends it text, two fingers zoom in and Stop ends it. Windows only.'] },
  { id: 'news', chapter: 3, since: first, page: 'news', title: ['Noticias y más', 'News and more'],
    moves: [{ at: `${cell('news', '.line')}, ${cell('news', '.over')}, ${cell('news', '.card')}`, say: ['Toca una noticia.', 'Tap a story.'] }],
    ok: ['Se abre en la PC. También hay mercado, paquetes, tareas, traductor, pomodoro, fotos y Google Home.', 'It opens on the PC. There is also market, packages, tasks, translator, pomodoro, photos and Google Home.'] },

  { id: 'sports', chapter: 3, since: '0.7.0', page: 'sports', title: ['Tus equipos', 'Your teams'],
    moves: [{ at: cell('sports', '.add'), say: ['Toca la estrella.', 'Tap the star.'], done: () => there('.back .teams .grid button') }, { at: '.back .teams .grid button[aria-pressed="false"]', say: ['Elige otro equipo.', 'Choose another team.'], done: () => there('.back .two .go') }, { at: '.back .two .go', say: ['Tú decides si sus partidos van a tu calendario. Toca Sí.', 'You decide if their matches go on your calendar. Tap Yes.'], done: () => !there('.back .two .go') }],
    ok: ['Están por deporte y liga, como carpetas, o los buscas por su nombre. En Siguiendo eliges sus avisos.', 'They are by sport and league, like folders, or search by name. Under Following you choose their alerts.'] },
  { id: 'result', chapter: 3, since: '0.7.0', page: 'calendar', title: ['Un partido que ya pasó', 'A past match'],
    moves: [{ at: cell('calendar', '.d.played'), say: ['Toca este día: aquí jugó uno de tus equipos.', 'Tap this day: one of your teams played.'], done: () => there('.pop .match') }, { at: small('.pop .match'), say: ['Toca el partido.', 'Tap the match.'], done: () => there('.matchfull') }, { at: small('.matchfull nav button:nth-child(3)'), say: ['Mira sus estadísticas.', 'See its statistics.'] }],
    ok: ['También están los eventos y las alineaciones. De UFC, tenis y Fórmula 1 se ve el resultado.', 'Plays and line-ups are there too. For UFC, tennis and Formula 1 you see the result.'] },
  { id: 'chat', chapter: 4, since: first, page: 'ai', title: ['Habla con Claude', 'Talk to Claude'],
    moves: [{ at: cell('ask', '.open'), say: ['Toca la tarjeta de Claude.', 'Tap the Claude card.'] }],
    ok: ['Le escribes o le dictas. En esta sección ves también tus límites y tu consumo. Se activa en Ajustes, en la PC.', 'Type or dictate. This section also shows your limits and usage. Turn it on in Settings, on the PC.'] },
  { id: 'approve', chapter: 4, since: first, page: 'ai', title: ['Responde a Claude', 'Answer Claude'], open: (p) => p.ask(),
    moves: [{ at: '.pager .permission .yes', say: ['Claude quiere cambiar un archivo. Toca Permitir.', 'Claude wants to change a file. Tap Allow.'] }],
    ok: ['Sigue trabajando sin que vayas a la PC. Sus preguntas y planes se responden igual.', 'It goes on without you going to the PC. Its questions and plans are answered the same way.'] },
  { id: 'notices', chapter: 4, since: first, page: 'home', title: ['Los avisos', 'Alerts'], open: (p) => p.tell(),
    moves: [{ at: '.notice .body', say: ['Toca el aviso para quitarlo.', 'Tap the alert to dismiss it.'] }],
    ok: ['También se quita deslizándolo. Con el celular en otra app te llegan como notificación.', 'Swiping it away works too. While you use another app they arrive as notifications.'] },

  { id: 'edit', chapter: 5, since: first, page: 'home', title: ['Edita tu panel', 'Edit your panel'],
    moves: [{ at: cell('vitals'), how: 'hold', say: ['Mantén pulsado este widget.', 'Hold this widget.'], done: () => there('.editor') }, { at: '.editor .screens .cell[data-type="vitals"]', how: 'bin', say: ['Arrástralo hasta la papelera, abajo en el centro.', 'Drag it to the bin, bottom centre.'], watch: many('.editor .screens .cell[data-type="vitals"]') }],
    ok: ['Así también se mueven. Con Deshacer vuelve, y nada cambia hasta que tocas Guardar.', 'That is how they move too. Undo brings it back, and nothing changes until you tap Save.'] },
  { id: 'add', chapter: 5, since: '0.7.0', page: 'home', title: ['Agrega widgets', 'Add widgets'], open: config('editor'),
    moves: [{ at: '.editor .plus', say: ['Toca el +, abajo.', 'Tap the +, at the bottom.'], done: () => there('.pop .ways') }, { at: '.pop [data-way="widget"]', say: ['Elige Widget.', 'Choose Widget.'], done: () => there('.pop .offer') }, { at: '.pop .offer .show', say: ['Toca el que más te guste.', 'Tap the one you like best.'] }],
    ok: ['Búscalos por nombre o por tema. También puedes arrastrar uno hasta su lugar.', 'Search by name or topic. You can also drag one to its place.'] },
  { id: 'around', chapter: 5, since: '0.7.0', page: 'home', title: ['Muévete mientras editas', 'Get around while editing'], open: config('editor'),
    moves: [{ at: '.editor nav .row button:nth-child(2)', say: ['Toca otra sección, abajo.', 'Tap another section, below.'], done: () => there('.editor nav .row button:nth-child(2)[aria-current]') }, { at: '.editor nav .row [aria-current]', say: ['Ahora toca su nombre.', 'Now tap its name.'], done: () => there('.pop .icons') }],
    ok: ['Ahí cambias su nombre y su ícono, o conviertes una pantalla en sección. Las flechas pasan de pantalla.', 'There you change its name and icon, or turn a screen into a section. The arrows change screen.'] },
  { id: 'join', chapter: 5, since: '0.7.0', page: 'home', title: ['Junta dos widgets', 'Join two widgets'], open: config('editor'),
    moves: [{ at: '.editor .screens .cell[data-type="glance"]', say: ['Toca este widget.', 'Tap this widget.'], done: () => there('.edits') }, { at: '.edits .act[data-join]', say: ['Toca Juntar con otro.', 'Tap Join with another.'], done: () => there('.edits .ask') }, { at: '.editor .screens .cell[data-type="vitals"]', say: ['Ahora toca el otro.', 'Now tap the other one.'], done: () => there('.editor .screens .cell[data-type="stack"]') }],
    ok: ['Los dos quedan en el mismo lugar y pasas de uno a otro deslizando.', 'Both share one place, and you go from one to the other by swiping.'] },
  { id: 'size', chapter: 5, since: '0.7.0', page: 'home', title: ['Cambia su tamaño', 'Change its size'], open: config('editor'),
    moves: [{ at: '.editor .screens .cell[data-type="glance"]', say: ['Toca este widget.', 'Tap this widget.'], done: () => there('.edits') }, { at: '.edits .act.go', say: ['Toca Personalizar.', 'Tap Customize.'], done: () => there('.pop [data-size]') },
      { at: '.pop [data-size][aria-pressed="false"]:not([data-size="tiny"])', say: ['Toca otro tamaño y míralo cambiar en tu sección.', 'Tap another size and watch it change in your section.'], watch: () => document.querySelector('.pop .said .now')?.textContent ?? '' }],
    ok: ['Arrástralo para moverlo y estíralo desde cualquier lado, aquí o sin abrir esta ventana.', 'Drag it to move it and stretch it from any side, here or without opening this window.'] },
  { id: 'sections', chapter: 5, since: '0.7.0', title: ['Secciones listas', 'Ready-made sections'], open: config('pages'),
    moves: [{ at: '.sheet .foot > .soft:first-child', say: ['Toca Agregar una sección.', 'Tap Add a section.'], done: () => there('.pop .ways') }, { at: '.pop [data-way="ready"]', say: ['Puedes empezar desde cero. Ahora elige una lista para usar.', 'You can start from scratch. Now choose a ready-made one.'], done: () => there('.back .card[data-ready]') }, { at: '.back .card[data-ready]:not(:has(.have))', say: ['Elige una para verla en grande.', 'Choose one to see it large.'], done: () => there('.back .head .pill') }, { at: '.back .head .pill', say: ['¿Te gusta? Agrégala a tus secciones.', 'Like it? Add it to your sections.'], done: () => !there('.back .head .pill.go') }],
    ok: ['Cámbiala a tu gusto. Con «Guardar para otra PC» llevas tus propias secciones a donde quieras.', 'Change it as you like. “Save for another PC” takes your own sections wherever you want.'] },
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
  { id: 'maker', chapter: 5, since: '0.7.0', title: ['Crea tu tema', 'Make your theme'], open: config('themes'),
    moves: [{ at: '.grid-themes .new', say: ['Toca Crear tema.', 'Tap Create theme.'], done: () => there('.theme-maker') }, { at: '.theme-maker [data-kind="photo"]', say: ['Puede ser sólido, difuminado o de una imagen. Toca Imagen.', 'It can be solid, blurred or from an image. Tap Image.'] }],
    ok: ['Eliges una foto y su fondo y sus colores pasan a tu panel. La foto no sale de tu Phone Deck.', 'Pick a photo, and its background and colours become your panel. The photo stays on your Phone Deck.'] },
  { id: 'settings', chapter: 5, since: '0.7.0', page: 'home', title: ['Dónde están los Ajustes', 'Where the Settings are'],
    moves: [{ at: '.where', say: ['Toca el nombre de la sección, arriba.', 'Tap the section’s name, at the top.'], done: () => there('.pop .tool') }, { at: '.pop .tool:not([data-edit])', say: ['Toca Ajustes. En la app también están en Tus PC.', 'Tap Settings. In the app they are in Your PCs too.'], done: () => there('.pop .doors') }, { at: '.pop .doors', how: 'look', say: ['Desde aquí llegas a todo. Dentro, la flecha regresa un paso y la X lo cierra.', 'From here you reach everything. Inside, the arrow goes back one step and the X closes it.'] }],
    ok: ['Cada PC puede tener su propio diseño, y todo se guarda en tu celular.', 'Each PC can have its own design, and everything is kept on your phone.'] },
  { id: 'onpc', chapter: 5, since: '0.7.0', title: ['Más cómodo en la PC', 'Easier on the PC'], open: config('settings'),
    moves: [{ at: '.sheet .soft[data-onpc]', say: ['Toca Ajustes en la PC.', 'Tap Settings on the PC.'] }],
    ok: ['En su navegador sale tu celular en grande: tocas cualquier parte y la cambias. Se guarda solo.', 'Its browser shows your phone, large: touch any part to change it. It saves by itself.'] },

  { id: 'profiles', chapter: 6, since: first, page: 'desk', title: ['Perfiles', 'Profiles'],
    moves: [{ at: cell('profiles', '.tile[aria-pressed="false"]'), say: ['Toca un perfil.', 'Tap a profile.'] }],
    ok: ['Cambia de un toque el volumen, el brillo, las apps y la sección. Al lado hay un temporizador para apagar la PC.', 'One tap changes volume, brightness, apps and section. There is also a timer to shut the PC down.'] },
  { id: 'lock', chapter: 6, since: first, app: true, page: 'home', title: ['Bloquea el panel', 'Lock the panel'], open: (p) => { p.state.locked = false; },
    moves: [{ at: 'header .lock', say: ['Toca el candado, arriba.', 'Tap the lock, at the top.'], done: (p) => p.state.locked }, { at: 'header .lock', how: 'hold', say: ['Para quitarlo, mantenlo pulsado.', 'To undo it, hold it.'], done: (p) => !p.state.locked }],
    ok: ['Evita toques por accidente. Si nadie toca el panel un rato, aparece un reloj grande.', 'It prevents accidental touches. If nobody touches the panel for a while, a large clock appears.'] },
  { id: 'updates', chapter: 6, since: now, app: true, page: 'home', card: 'update', title: ['Versiones nuevas', 'New versions'],
    moves: [{ at: '.learn-card button', say: ['Así te avisará la app. Toca Actualizar.', 'This is how the app will tell you. Tap Update.'] }],
    ok: ['Se descarga aquí mismo y Android te pide confirmar. Después verás solo las funciones nuevas.', 'It downloads right here and Android asks you to confirm. Then you only see the new features.'] },
  { id: 'look', chapter: 6, since: '0.7.0', title: ['Busca una actualización', 'Check for updates'], open: config('settings'),
    moves: [{ at: '.sheet .row.version button', say: ['Toca Buscar actualización.', 'Tap Check for updates.'] }],
    ok: ['Te dice al momento si hay una versión nueva. Phone Deck también busca solo cada 6 horas.', 'It tells you right away if there is a new version. Phone Deck also checks by itself every 6 hours.'] },
  { id: 'help', chapter: 6, since: first, title: ['Copia y ayuda', 'Backup and help'], open: config('settings'),
    moves: [{ at: '.sheet .row.again', how: 'look', say: ['Aquí puedes repetir este tutorial cuando quieras.', 'Repeat this tutorial here whenever you like.'] }],
    ok: ['Al lado guardas una copia de tu diseño. Si algo falla, usa Reportar un problema, en Ajustes.', 'Next to it you save a copy of your design. If something fails, use Report a problem, in Settings.'] },
];

/** The lessons for someone who had that version; '' for someone new, who gets all of them. */
export const lessonsSince = (had: string, app: boolean): Lesson[] => lessons.filter((l) => (app || !l.app) && (!had || newer(l.since, had)));
