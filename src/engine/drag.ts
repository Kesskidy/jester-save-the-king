export interface DragDropPayload {
  id: string;
  sourceEl: HTMLElement;
  clientX: number;
  clientY: number;
  dropzone: HTMLElement | null;
  dropzoneId: string | null;
}

export interface DraggableOptions {
  /** Identifiant logique de l'élément déplacé */
  id: string;
  /** Sélecteur CSS des zones de dépôt compatibles */
  dropzoneSelector?: string;
  /** Cloner un fantôme (ex: inventaire) ou déplacer l'élément lui-même */
  mode?: 'ghost' | 'move';
  onStart?: (payload: DragDropPayload) => void;
  onMove?: (payload: DragDropPayload) => void;
  onDrop?: (payload: DragDropPayload) => void;
  onCancel?: (payload: DragDropPayload) => void;
}

export interface DraggableHandle {
  destroy(): void;
}

/**
 * Rend un élément déplaçable à la souris et au doigt via Pointer Events + setPointerCapture.
 * Anime uniquement transform/opacity pour garder 60 fps.
 */
export function makeDraggable(
  element: HTMLElement,
  options: DraggableOptions,
): DraggableHandle {
  const dropzoneSelector = options.dropzoneSelector ?? '[data-dropzone]';
  const mode = options.mode ?? 'ghost';

  let activePointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let offsetX = 0;
  let offsetY = 0;
  let ghostEl: HTMLElement | null = null;
  let hoveredDropzone: HTMLElement | null = null;

  function findDropzone(clientX: number, clientY: number): HTMLElement | null {
    const prevVisibility = mode === 'move' ? element.style.pointerEvents : '';
    if (mode === 'move') {
      element.style.pointerEvents = 'none';
    }
    const target = document.elementFromPoint(clientX, clientY);
    if (mode === 'move') {
      element.style.pointerEvents = prevVisibility;
    }
    if (!target) return null;
    const zone = target.closest<HTMLElement>(dropzoneSelector);
    if (!zone || zone === element) return null;
    return zone;
  }

  function setHovered(zone: HTMLElement | null): void {
    if (hoveredDropzone === zone) return;
    if (hoveredDropzone) {
      hoveredDropzone.classList.remove('is-drop-hover');
    }
    hoveredDropzone = zone;
    if (hoveredDropzone) {
      hoveredDropzone.classList.add('is-drop-hover');
    }
  }

  function makePayload(
    clientX: number,
    clientY: number,
    dropzone: HTMLElement | null,
  ): DragDropPayload {
    return {
      id: options.id,
      sourceEl: element,
      clientX,
      clientY,
      dropzone,
      dropzoneId: dropzone?.dataset.dropzone ?? null,
    };
  }

  function cleanupVisuals(): void {
    setHovered(null);
    element.classList.remove('is-dragging');
    if (ghostEl) {
      ghostEl.remove();
      ghostEl = null;
    } else if (mode === 'move') {
      element.style.transform = '';
      element.style.zIndex = '';
    }
  }

  function onPointerDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerId !== null) return;

    e.preventDefault();
    activePointerId = e.pointerId;
    element.setPointerCapture(e.pointerId);

    const rect = element.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;

    element.classList.add('is-dragging');

    if (mode === 'ghost') {
      const clone = element.cloneNode(true) as HTMLElement;
      clone.classList.add('drag-ghost');
      clone.style.position = 'fixed';
      clone.style.left = '0';
      clone.style.top = '0';
      clone.style.width = `${rect.width}px`;
      clone.style.height = `${rect.height}px`;
      clone.style.margin = '0';
      clone.style.pointerEvents = 'none';
      clone.style.zIndex = '9999';
      clone.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1.05)`;
      document.body.appendChild(clone);
      ghostEl = clone;
    } else {
      element.style.zIndex = '500';
    }

    options.onStart?.(makePayload(e.clientX, e.clientY, null));
  }

  function onPointerMove(e: PointerEvent): void {
    if (e.pointerId !== activePointerId) return;

    if (ghostEl) {
      const x = e.clientX - offsetX;
      const y = e.clientY - offsetY;
      ghostEl.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.05)`;
    } else if (mode === 'move') {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      element.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }

    const zone = findDropzone(e.clientX, e.clientY);
    setHovered(zone);
    options.onMove?.(makePayload(e.clientX, e.clientY, zone));
  }

  function finishDrag(e: PointerEvent, cancelled: boolean): void {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    if (element.hasPointerCapture(e.pointerId)) {
      element.releasePointerCapture(e.pointerId);
    }

    const zone = cancelled ? null : findDropzone(e.clientX, e.clientY);
    cleanupVisuals();

    const payload = makePayload(e.clientX, e.clientY, zone);
    if (cancelled) {
      options.onCancel?.(payload);
    } else {
      options.onDrop?.(payload);
    }
  }

  function onPointerUp(e: PointerEvent): void {
    finishDrag(e, false);
  }

  function onPointerCancel(e: PointerEvent): void {
    finishDrag(e, true);
  }

  element.style.touchAction = 'none';
  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointermove', onPointerMove);
  element.addEventListener('pointerup', onPointerUp);
  element.addEventListener('pointercancel', onPointerCancel);

  return {
    destroy(): void {
      cleanupVisuals();
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerUp);
      element.removeEventListener('pointercancel', onPointerCancel);
    },
  };
}
