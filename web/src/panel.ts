import { mount } from 'svelte';
import './theme.css';
import './widgets.css';
import Panel from './Panel.svelte';

mount(Panel, { target: document.getElementById('app')! });
