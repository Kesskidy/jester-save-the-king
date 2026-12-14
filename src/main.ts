import { mountLabShell } from './lab/shell';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app introuvable');

mountLabShell(app);
