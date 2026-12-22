// Safari doesn't always emit dblclick after two touches. Resolve the pair
// before choosing a site, leaving all continuous gestures to the board.
const distance = (point, event) => Math.hypot(point.x - event.clientX, point.y - event.clientY);

// Roll and placement confirmation give way to End Turn under the same
// thumb. Suppress only a repeat at that spot, never delay a first tap.
export function createCommandTapGuard() {
  let last = null;
  return (event, endsTurn) => {
    if (event.detail === 0) return false; // Keyboard or assistive activation.
    const repeat = last && event.timeStamp - last.time < 350 && distance(last, event) < 24;
    last = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    return endsTurn && Boolean(repeat);
  };
}

export function createBoardTaps(zoom) {
  let contact = null;
  let pending = null;
  function cancel() {
    clearTimeout(pending?.timeout);
    contact = pending = null;
  }
  return {
    cancel,
    down(event) {
      const twice = pending && distance(pending, event) < 23;
      cancel();
      if (event.isPrimary) {
        contact = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, twice };
      }
    },
    move(event) {
      if (contact && distance(contact, event) > 9) cancel();
    },
    up(event, choose) {
      const start = contact;
      if (!start || event.pointerId !== start.id) return;
      contact = null;
      if (distance(start, event) > 9 || event.timeStamp - start.time > 550) return;
      if (start.twice) {
        zoom(start.x, start.y);
        return;
      }
      pending = {
        ...start,
        timeout: setTimeout(() => {
          pending = null;
          choose?.();
        }, 230),
      };
    },
  };
}

export function toggleBoardZoom(camera, x, y, reduced) {
  if (!camera) return;
  const { scale, positionX, positionY } = camera.instance.transformState;
  const duration = reduced ? 0 : 240;
  if (scale > 1.05) {
    camera.setTransform(0, 0, 1, duration);
    return;
  }
  const ratio = 2 / scale;
  camera.setTransform(x - (x - positionX) * ratio, y - (y - positionY) * ratio, 2, duration);
}
