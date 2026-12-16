import './lab.css';
import type { LabDemo } from '../engine/types';
import { createBalanceS6Demo } from './demos/balance-s6';
import { createBanquetS7Demo } from './demos/banquet-s7';
import { createCabinetS6Demo } from './demos/cabinet-s6';
import { createCellS4Demo } from './demos/cell-s4';
import { createCandleKeyS1Demo } from './demos/candle-key-s1';
import { createChainsS3Demo } from './demos/chains-s3';
import { createCookS2Demo } from './demos/cook-s2';
import { createCrankTunnelS5Demo } from './demos/crank-tunnel-s5';
import { createKitchenS2Demo } from './demos/kitchen-s2';
import { createInventoryDndDemo } from './demos/inventory-dnd';
import { createOfficeS1Demo } from './demos/office-s1';
import { createPouchCraftDemo } from './demos/pouch-craft';
import { createPuppetCaesarS4Demo } from './demos/puppet-caesar-s4';
import { createStealthReflexDemo } from './demos/stealth-reflex-s2-s7';
import { createUiKitDemo } from './demos/ui-kit';

export function mountLabShell(container: HTMLElement): void {
  const demos: LabDemo[] = [
    createUiKitDemo(),
    createOfficeS1Demo(),
    createKitchenS2Demo(),
    createCookS2Demo(),
    createCellS4Demo(),
    createCabinetS6Demo(),
    createBanquetS7Demo(),
    createChainsS3Demo(),
    createPouchCraftDemo(),
    createInventoryDndDemo(),
    createCandleKeyS1Demo(),
    createPuppetCaesarS4Demo(),
    createCrankTunnelS5Demo(),
    createBalanceS6Demo(),
    createStealthReflexDemo(),
  ];

  container.innerHTML = `
    <div class="lab-layout">
      <header class="lab-topbar" role="tablist" aria-label="Prototypes mécaniques">
        <span class="lab-brand">LAB MÉCANIQUES</span>
      </header>
      <main class="lab-stage-wrap">
        <section class="lab-stage" data-slot="stage"></section>
      </main>
    </div>
  `;

  const topbar = container.querySelector<HTMLElement>('.lab-topbar');
  const stage = container.querySelector<HTMLElement>('[data-slot="stage"]');
  if (!topbar || !stage) return;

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
    topbar.appendChild(btn);
    tabButtons.set(demo.id, btn);
  }

  // une démo peut en ouvrir une autre (enchaînement des salles) : root.dispatchEvent(new CustomEvent('lab:goto', { detail: id, bubbles: true }))
  stage.addEventListener('lab:goto', (e) => {
    const next = demos.find((d) => d.id === (e as CustomEvent<string>).detail);
    if (next) selectDemo(next);
  });

  const initialId = new URLSearchParams(window.location.search).get('demo');
  const initialDemo = demos.find((d) => d.id === initialId) ?? demos[0];
  if (initialDemo) {
    selectDemo(initialDemo);
  }
}
