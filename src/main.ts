import './styles/tokens.css';
import './styles/base.css';
import { applyDebugParams } from './engine/debug';
import { createScenes } from './engine/scenes';
import { createStore } from './engine/state';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app introuvable');

const state = createStore();
applyDebugParams(state);
void createScenes(app, state).goTo(state.get().currentRoom);
