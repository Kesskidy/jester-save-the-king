import type { RoomModule } from '../../engine/types';
import { mountPlaceholder } from '../placeholder';
import { data } from './data';
import './style.css';

export const room: RoomModule = {
  id: 'room3',
  mount: (root, ctx) => mountPlaceholder(root, ctx, 'room3', data),
  unmount() {},
};
