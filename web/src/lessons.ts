import { newer } from '../../shared/update.ts';
import type { Practice } from './practice.ts';

/** In Spanish and in English. */
export type Words = [string, string];
/** One thing to do in a lesson. It ends with a tap on `at`, unless `done` or `watch` say otherwise. */
export interface Move {
  /** What lights up, and the only thing that can be touched meanwhile. */
  at: string; say: Words;
  how?: 'tap' | 'hold' | 'swipe' | 'slide' | 'bin' | 'look';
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
const there = (css: string) => !!document.body.querySelector(css);
const many = (css: string) => () => String(document.body.querySelectorAll(css).length);
const config = (tool: string) => () => void dispatchEvent(new CustomEvent('config-open', { detail: tool }));
const first = '0.1.0', now = '0.6.0';

/** Every feature of the panel, each with something to do. A new feature brings its lesson here, with the version it comes in. */
export const lessons: Lesson[] = [
  { id: 'connect', chapter: 0, since: first, app: true, title: ['Conecta tu PC', 'Connect your PC'], open: () => void dispatchEvent(new Event('phonedeck-pcs')),
    moves: [{ at: '.list .systems:not(.turns) button', say: ['Elige el sistema de tu PC.', 'Choose your PC’s system.'] }],
    ok: ['Escribe ese comando en la terminal de la PC, con los dos en la misma red. No se instala nada.', 'Type that command in the PC’s terminal, with both on the same network. Nothing is installed.'] },
  { id: 'computers', chapter: 0, since: first, app: true, page: 'home', title: ['Varias computadoras', 'Several computers'],
    moves: [{ at: 'header .pcs', say: ['Toca el nombre de la PC, arriba.', 'Tap the PC’s name, at the top.'], done: () => there('.list .row') }, { at: '.list .row:not(.here) .pc', say: ['Elige la otra PC.', 'Choose the other PC.'], watch: () => document.querySelector('header .host')?.textContent ?? '' }],
    ok: ['Así pasas de una a otra. Si aceptas «Recordar», se conectan después sin el comando.', 'That is how you switch. If you accept “Remember”, they connect later without the command.'] },
  { id: 'wake', chapter: 0, since: now, app: true, page: 'home', card: 'wake', title: ['Enciende la PC', 'Turn the PC on'],
    moves: [{ at: '.learn-card button', say: ['Tu PC está apagada. Toca Encender.', 'Your PC is off. Tap Turn on.'] }],
    ok: ['Sale en las PC recordadas, al abrir la app. La PC debe permitir que la enciendan por la red.', 'It shows on remembered PCs, when you open the app. The PC has to allow being turned on over the network.'] },

  { id: 'pages', chapter: 1, since: first, page: 'home', title: ['Cambia de página', 'Change page'],
    moves: [{ at: '.pager', how: 'swipe', say: ['Desliza el panel hacia la izquierda.', 'Swipe the panel to the left.'], watch: () => { const p = document.querySelector('.pager'); return p ? String(Math.round(p.scrollLeft / p.clientWidth)) : ''; } }, { at: 'nav button:not([aria-current])', say: ['También puedes tocar un ícono de abajo.', 'You can also tap an icon below.'] }],
    ok: ['El nombre de la página, arriba, te las muestra todas juntas.', 'The page’s name, at the top, shows them all together.'] },
  { id: 'home', chapter: 1, since: first, page: 'home', title: ['Lo importante, a la vista', 'What matters, in sight'],
    moves: [{ at: cell('now'), how: 'look', say: ['Esta tarjeta cambia sola: tu reunión, el juego, la música o el clima.', 'This card changes by itself: your meeting, the game, the music or the weather.'] }, { at: cell('vitals'), how: 'look', say: ['Y aquí ves cómo va tu PC.', 'And here is how your PC is doing.'] }],
    ok: ['Hay más: temperaturas, discos, red, procesos y prueba de velocidad.', 'There is more: temperatures, disks, network, processes and a speed test.'] },
  { id: 'buttons', chapter: 1, since: first, page: 'control', title: ['Botones', 'Buttons'],
    moves: [{ at: cell('buttons', '.tab[aria-selected="false"]'), say: ['Toca el otro grupo.', 'Tap the other group.'] }, { at: cell('buttons', '.keys button'), say: ['Ahora toca un botón.', 'Now tap a button.'] }],
    ok: ['En tu PC se abriría esa app. Un grupo también puede salir solo al usar un programa.', 'On your PC that app would open. A group can also show by itself when you use a program.'] },
  { id: 'volume', chapter: 1, since: first, page: 'control', title: ['El volumen de cada app', 'The volume of each app'],
    moves: [{ at: cell('mixer', 'input[type="range"]'), how: 'slide', say: ['Mueve el volumen de una app.', 'Move the volume of an app.'] }],
    ok: ['Al tocar su ícono la silencias, y otra vez vuelve como estaba.', 'Tap its icon to mute it, and again to bring it back as it was.'] },
  { id: 'microphone', chapter: 1, since: now, page: 'control', title: ['Cambia de micrófono', 'Change the microphone'],
    moves: [{ at: cell('mixer', '.device'), say: ['Toca el micrófono.', 'Tap the microphone.'], done: () => there('.pop .one') }, { at: '.pop .one[aria-pressed="false"]', say: ['Elige otro.', 'Choose another one.'] }],
    ok: ['Al lado eliges por dónde suena. También sirve en medio de una llamada.', 'Next to it you choose where sound comes out. It works during a call too.'] },
  { id: 'search', chapter: 1, since: first, page: 'home', title: ['Busca lo que sea', 'Find anything'],
    moves: [{ at: 'header .lens', say: ['Toca la lupa, arriba.', 'Tap the magnifier, at the top.'] }],
    ok: ['Encuentra apps y archivos de tu PC, o busca en la web. También puedes dictar.', 'It finds apps and files on your PC, or searches the web. You can dictate too.'] },

  { id: 'music', chapter: 2, since: first, page: 'music', title: ['Tu música', 'Your music'],
    moves: [{ at: cell('media', '.controls .main'), say: ['Toca el botón de pausa.', 'Tap the pause button.'] }, { at: cell('media', '.cover'), say: ['Ahora toca la carátula.', 'Now tap the cover.'], done: () => there('.music[role="dialog"]') }],
    ok: ['A pantalla completa ves la letra, o el visualizador si la canción no la tiene.', 'Full screen shows the lyrics, or the visualizer if the song has none.'] },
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
    ok: ['La pones al frente, la minimizas o la cierras. En esta página también están el portapapeles, los archivos y las notas.', 'Bring it to the front, minimize it or close it. This page also has the clipboard, files and notes.'] },
  { id: 'live', chapter: 3, since: now, page: 'liveApp', title: ['Una app en vivo', 'A live app'], open: (p) => { p.state.saved = false; },
    moves: [{ at: cell('app', '.place'), say: ['Esta es una ventana de tu PC. Tócala.', 'This is a window of your PC. Tap it.'], done: () => there('.whole') }, { at: '.whole .bar .say[aria-pressed]', say: ['Activa Tocar.', 'Turn on Touch.'], done: () => there('.whole.touching') },
      { at: '.whole .picture', say: ['Ahora toca Guardar, dentro de la ventana.', 'Now tap Save, inside the window.'], done: (p) => p.state.saved, part: (el, p) => {
        const r = el.getBoundingClientRect(), w = Math.min(r.width, r.height * 16 / 9), h = w * 9 / 16, x = r.left + (r.width - w) / 2, y = r.top + (r.height - h) / 2;
        return new DOMRect(x + p.button.x * w, y + p.button.y * h, p.button.w * w, p.button.h * h);
      } }],
    ok: ['Con Escribir le mandas texto, con dos dedos la acercas y con Detener la paras. Solo en Windows.', 'Write sends it text, two fingers zoom in and Stop ends it. Windows only.'] },
  { id: 'news', chapter: 3, since: first, page: 'news', title: ['Noticias y más', 'News and more'],
    moves: [{ at: `${cell('news', '.line')}, ${cell('news', '.over')}, ${cell('news', '.card')}`, say: ['Toca una noticia.', 'Tap a story.'] }],
    ok: ['Se abre en la PC. También hay mercado, deportes, paquetes, tareas, traductor, pomodoro, fotos y Google Home.', 'It opens on the PC. There is also market, sports, packages, tasks, translator, pomodoro, photos and Google Home.'] },

  { id: 'chat', chapter: 4, since: first, page: 'ai', title: ['Habla con Claude', 'Talk to Claude'],
    moves: [{ at: cell('ask', '.open'), say: ['Toca la tarjeta de Claude.', 'Tap the Claude card.'] }],
    ok: ['Le escribes o le dictas. En esta página ves también tus límites y tu consumo. Se activa en Ajustes, en la PC.', 'Type or dictate. This page also shows your limits and usage. Turn it on in Settings, on the PC.'] },
  { id: 'approve', chapter: 4, since: first, page: 'ai', title: ['Responde a Claude', 'Answer Claude'], open: (p) => p.ask(),
    moves: [{ at: '.pager .permission .yes', say: ['Claude quiere cambiar un archivo. Toca Permitir.', 'Claude wants to change a file. Tap Allow.'] }],
    ok: ['Sigue trabajando sin que vayas a la PC. Sus preguntas y planes se responden igual.', 'It goes on without you going to the PC. Its questions and plans are answered the same way.'] },
  { id: 'notices', chapter: 4, since: first, page: 'home', title: ['Los avisos', 'Alerts'], open: (p) => p.tell(),
    moves: [{ at: '.notice .body', say: ['Toca el aviso para quitarlo.', 'Tap the alert to dismiss it.'] }],
    ok: ['También se quita deslizándolo. Con el celular en otra app te llegan como notificación.', 'Swiping it away works too. While you use another app they arrive as notifications.'] },

  { id: 'edit', chapter: 5, since: first, page: 'home', title: ['Edita tu panel', 'Edit your panel'],
    moves: [{ at: cell('vitals'), how: 'hold', say: ['Mantén pulsado este widget.', 'Hold this widget.'], done: () => there('.editor') }, { at: '.editor .screens .cell[data-type="vitals"]', how: 'bin', say: ['Arrástralo hasta la papelera, abajo en el centro.', 'Drag it to the bin, bottom centre.'], watch: many('.editor .screens .cell[data-type="vitals"]') }],
    ok: ['Así también se mueven. Con Deshacer vuelve, y nada cambia hasta que tocas Guardar.', 'That is how they move too. Undo brings it back, and nothing changes until you tap Save.'] },
  { id: 'add', chapter: 5, since: first, page: 'home', title: ['Agrega widgets', 'Add widgets'], open: config('editor'),
    moves: [{ at: '.editor footer .go', say: ['Toca Agregar.', 'Tap Add.'], done: () => there('.pop .offer') }, { at: '.pop .offer .show', say: ['Toca el que más te guste.', 'Tap the one you like best.'] }],
    ok: ['Los encuentras por tema o por nombre, y se ven como van a quedar.', 'Find them by topic or by name; they look just as they will.'] },
  { id: 'size', chapter: 5, since: first, page: 'home', title: ['Cambia su tamaño', 'Change its size'], open: config('editor'),
    moves: [{ at: '.editor .screens .cell[data-type="glance"]', say: ['Toca este widget.', 'Tap this widget.'], done: () => there('.edits') }, { at: '.edits .act:first-child', say: ['Toca Tamaño.', 'Tap Size.'], done: () => there('.pop .cells') },
      { at: '.pop .cells', say: ['Toca cuántos cuadros quieres que ocupe.', 'Tap how many squares it should take.'], watch: () => document.querySelector('.pop .now')?.textContent ?? '', part: (el) => el.children[el.children.length - 1].getBoundingClientRect() }],
    ok: ['Desde un cuadro hasta la pantalla entera. Ahí mismo cambias su color y su gráfico, o haces una pila.', 'From one square to the whole screen. There you also change its colour and chart, or make a stack.'] },
  { id: 'sections', chapter: 5, since: first, title: ['Tus páginas', 'Your pages'], open: config('pages'),
    moves: [{ at: '.sheet .foot > .soft:not(.x)', say: ['Toca Agregar.', 'Tap Add.'], done: () => there('.sheet .foot .more') }, { at: '.sheet .foot .more .soft', say: ['Elige una.', 'Choose one.'] }],
    ok: ['Se ordenan arrastrándolas. Con «Elegir un diseño» empiezas con uno ya hecho.', 'Drag them into order. “Choose a design” starts you with one already made.'] },
  { id: 'gallery', chapter: 5, since: first, title: ['Tus botones', 'Your buttons'], open: config('buttons'),
    moves: [{ at: '.pop .keys .add', say: ['Toca Agregar.', 'Tap Add.'], done: () => there('.offers .offer') }, { at: '.offers .offer button', say: ['Toca uno para agregarlo.', 'Tap one to add it.'], done: () => there('.offers .offer.on') }],
    ok: ['Hay apps, acciones, páginas web y grupos ya hechos. También se ordenan y se borran arrastrando.', 'There are apps, actions, web pages and ready-made groups. Drag to sort or delete them too.'] },
  { id: 'themes', chapter: 5, since: first, title: ['Temas', 'Themes'], open: config('themes'),
    moves: [{ at: '.grid-themes .theme:not(.on)', say: ['Toca uno para probarlo.', 'Tap one to try it.'], done: () => there('.bar[role="dialog"] .go') }, { at: '.bar[role="dialog"] .go', say: ['¿Te gusta? Toca para usarlo.', 'Like it? Tap to use it.'] }],
    ok: ['Puedes crear el tuyo, y usar uno de día y otro de noche.', 'You can make your own, and use one by day and another by night.'] },
  { id: 'settings', chapter: 5, since: first, page: 'config', title: ['Ajustes', 'Settings'],
    moves: [{ at: cell('config', '.big'), how: 'look', say: ['Desde esta página llegas a todo lo que acabas de probar.', 'From this page you reach everything you have just tried.'] }],
    ok: ['Se puede editar más cómodo en el navegador de la PC, y cada PC puede tener su propio diseño.', 'Editing is easier in the PC’s browser, and each PC can have its own design.'] },

  { id: 'profiles', chapter: 6, since: first, page: 'desk', title: ['Perfiles', 'Profiles'],
    moves: [{ at: cell('profiles', '.tile[aria-pressed="false"]'), say: ['Toca un perfil.', 'Tap a profile.'] }],
    ok: ['Cambia de un toque el volumen, el brillo, las apps y la página. Al lado hay un temporizador para apagar la PC.', 'One tap changes volume, brightness, apps and page. There is also a timer to shut the PC down.'] },
  { id: 'lock', chapter: 6, since: first, app: true, page: 'home', title: ['Bloquea el panel', 'Lock the panel'], open: (p) => { p.state.locked = false; },
    moves: [{ at: 'header .lock', say: ['Toca el candado, arriba.', 'Tap the lock, at the top.'], done: (p) => p.state.locked }, { at: 'header .lock', how: 'hold', say: ['Para quitarlo, mantenlo pulsado.', 'To undo it, hold it.'], done: (p) => !p.state.locked }],
    ok: ['Evita toques por accidente. Si nadie toca el panel un rato, aparece un reloj grande.', 'It prevents accidental touches. If nobody touches the panel for a while, a large clock appears.'] },
  { id: 'updates', chapter: 6, since: now, app: true, page: 'home', card: 'update', title: ['Versiones nuevas', 'New versions'],
    moves: [{ at: '.learn-card button', say: ['Así te avisará la app. Toca Actualizar.', 'This is how the app will tell you. Tap Update.'] }],
    ok: ['Se descarga aquí mismo y Android te pide confirmar. Después verás solo las funciones nuevas.', 'It downloads right here and Android asks you to confirm. Then you only see the new features.'] },
  { id: 'help', chapter: 6, since: first, title: ['Copia y ayuda', 'Backup and help'], open: config('settings'),
    moves: [{ at: '.sheet .row.again', how: 'look', say: ['Aquí puedes repetir este tutorial cuando quieras.', 'Repeat this tutorial here whenever you like.'] }],
    ok: ['Al lado guardas una copia de tu diseño. Si algo falla, usa Reportar un problema, en Ajustes.', 'Next to it you save a copy of your design. If something fails, use Report a problem, in Settings.'] },
];

/** The lessons for someone who had that version; '' for someone new, who gets all of them. */
export const lessonsSince = (had: string, app: boolean): Lesson[] => lessons.filter((l) => (app || !l.app) && (!had || newer(l.since, had)));
