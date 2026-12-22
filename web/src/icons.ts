/** The icons a button can have. Buttons store the name on the left. */
import AppWindow from '@tabler/icons-svelte/icons/app-window';
import Bolt from '@tabler/icons-svelte/icons/bolt';
import Chrome from '@tabler/icons-svelte/icons/brand-chrome';
import Discord from '@tabler/icons-svelte/icons/brand-discord';
import Github from '@tabler/icons-svelte/icons/brand-github';
import Spotify from '@tabler/icons-svelte/icons/brand-spotify';
import Steam from '@tabler/icons-svelte/icons/brand-steam';
import Twitch from '@tabler/icons-svelte/icons/brand-twitch';
import Vscode from '@tabler/icons-svelte/icons/brand-vscode';
import Whatsapp from '@tabler/icons-svelte/icons/brand-whatsapp';
import Youtube from '@tabler/icons-svelte/icons/brand-youtube';
import Broadcast from '@tabler/icons-svelte/icons/broadcast';
import Bulb from '@tabler/icons-svelte/icons/bulb';
import Calculator from '@tabler/icons-svelte/icons/calculator';
import Calendar from '@tabler/icons-svelte/icons/calendar';
import Camera from '@tabler/icons-svelte/icons/camera';
import Clipboard from '@tabler/icons-svelte/icons/clipboard';
import Code from '@tabler/icons-svelte/icons/code';
import Coffee from '@tabler/icons-svelte/icons/coffee';
import Command from '@tabler/icons-svelte/icons/command';
import Copy from '@tabler/icons-svelte/icons/copy';
import Desktop from '@tabler/icons-svelte/icons/device-desktop';
import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
import Folder from '@tabler/icons-svelte/icons/folder';
import Headphones from '@tabler/icons-svelte/icons/headphones';
import Home from '@tabler/icons-svelte/icons/home';
import Keyboard from '@tabler/icons-svelte/icons/keyboard';
import Link from '@tabler/icons-svelte/icons/link';
import Lock from '@tabler/icons-svelte/icons/lock';
import Mail from '@tabler/icons-svelte/icons/mail';
import Message from '@tabler/icons-svelte/icons/message';
import Microphone from '@tabler/icons-svelte/icons/microphone';
import Moon from '@tabler/icons-svelte/icons/moon';
import Music from '@tabler/icons-svelte/icons/music';
import Notes from '@tabler/icons-svelte/icons/notes';
import Photo from '@tabler/icons-svelte/icons/photo';
import Power from '@tabler/icons-svelte/icons/power';
import Printer from '@tabler/icons-svelte/icons/printer';
import Robot from '@tabler/icons-svelte/icons/robot';
import Briefcase from '@tabler/icons-svelte/icons/briefcase';
import Plane from '@tabler/icons-svelte/icons/plane';
import Book from '@tabler/icons-svelte/icons/book';
import Rocket from '@tabler/icons-svelte/icons/rocket';
import Screenshot from '@tabler/icons-svelte/icons/screenshot';
import Star from '@tabler/icons-svelte/icons/star';
import Sunrise from '@tabler/icons-svelte/icons/sunrise';
import Target from '@tabler/icons-svelte/icons/target-arrow';
import Terminal from '@tabler/icons-svelte/icons/terminal-2';
import User from '@tabler/icons-svelte/icons/user';
import Video from '@tabler/icons-svelte/icons/video';
import Volume from '@tabler/icons-svelte/icons/volume';
import World from '@tabler/icons-svelte/icons/world';

export const icons: Record<string, typeof Bolt> = {
  bolt: Bolt, star: Star, rocket: Rocket, 'target-arrow': Target, sunrise: Sunrise, moon: Moon, coffee: Coffee, bulb: Bulb, home: Home, power: Power, lock: Lock,
  'app-window': AppWindow, 'device-desktop': Desktop, folder: Folder, 'terminal-2': Terminal, code: Code, command: Command, keyboard: Keyboard, robot: Robot,
  copy: Copy, clipboard: Clipboard, screenshot: Screenshot, printer: Printer, calculator: Calculator, notes: Notes, calendar: Calendar, mail: Mail, message: Message,
  world: World, link: Link, photo: Photo, music: Music, volume: Volume, headphones: Headphones, microphone: Microphone, camera: Camera, video: Video, broadcast: Broadcast,
  'device-gamepad-2': Gamepad, user: User, 'brand-chrome': Chrome, 'brand-vscode': Vscode, 'brand-github': Github, 'brand-discord': Discord, 'brand-spotify': Spotify,
  briefcase: Briefcase, plane: Plane, book: Book, 'brand-steam': Steam, 'brand-youtube': Youtube, 'brand-twitch': Twitch, 'brand-whatsapp': Whatsapp,
};
export const iconOf = (name: string) => icons[name] ?? Bolt;
