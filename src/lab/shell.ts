import './lab.css';
import type { LabDemo } from '../engine/types';
import { createPouchCraftDemo } from './demos/pouch-craft';
import { createUiKitDemo } from './demos/ui-kit';

const ROOM_LINKS: ReadonlyArray<{ n: number; label: string }> = [
  { n: 1, label: 'S1' },
  { n: 2, label: 'S2' },
  { n: 3, label: 'S3' },
  { n: 4, label: 'S4' },
  { n: 5, label: 'S5' },
  { n: 6, label: 'S6' },
  { n: 7, label: 'S7' },
];

export function mountLabShell(container: HTMLElement): void {
  const demos: LabDemo[] = [createUiKitDemo(), createPouchCraftDemo()];

  container.innerHTML = `
    <div class="lab-layout">
      <header class="lab-topbar" role="tablist" aria-label="Outils UI et inventaire">
        <span class="lab-brand">LAB OUTILS</span>
        <div class="lab-tabs" data-slot="tabs"></div>
        <nav class="lab-quick-links" aria-label="Accès direct aux salles">
          <a class="lab-link is-home" href="./">Jeu</a>
          ${ROOM_LINKS.map((r) => `<a class="lab-link" href="?salle=${r.n}">${r.label}</a>`).join('')}
          <a class="lab-link" href="?salle=1&debug=1">Debug</a>
        </nav>
      </header>
      <main class="lab-stage-wrap">
        <section class="lab-stage" data-slot="stage"></section>
      </main>
    </div>
  `;

  const tabsHost = container.querySelector<HTMLElement>('[data-slot="tabs"]');
  const stage = container.querySelector<HTMLElement>('[data-slot="stage"]');
  if (!tabsHost || !stage) return;

  let activeDemo: LabDemo | null = null;
  const tabButtons = new Map<string, HTMLButtonElement>();

  function selectDemo(demo: LabDemo): void {
    if (activeDemo?.id === demo.id) return;
    activeDemo?.unmount();
    stage!.innerHTML = '';

    for (const [id, btn] of tabButtons) {
      const isCurrent = id === demo.id;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-selected', String(isCurrent));
    }

    activeDemo = demo;
    demo.mount(stage!);

    const url = new URL(window.location.href);
    url.searchParams.set('lab', '1');
    url.searchParams.set('demo', demo.id);
    window.history.replaceState(null, '', url.toString());
  }

  for (const demo of demos) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'lab-tab';
    btn.textContent = demo.label;
    btn.addEventListener('click', () => selectDemo(demo));
    tabsHost.appendChild(btn);
    tabButtons.set(demo.id, btn);
  }

  const initialId = new URLSearchParams(window.location.search).get('demo');
  const initialDemo = demos.find((d) => d.id === initialId) ?? demos[0];
  if (initialDemo) {
    selectDemo(initialDemo);
  }
}
