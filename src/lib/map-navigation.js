import { flushSync } from 'react-dom';

const mapRoute = /^map(?:\/|$)/;
const ease = 'cubic-bezier(.22,.68,.18,1)';

export function mapNavigation(commit) {
  let serial = 0, transition = null, players = [];
  const clearAnchor = () => document.querySelectorAll('[data-km-focus]').forEach(el => el.removeAttribute('data-km-focus'));
  function cancel() {
    serial++;
    transition?.skipTransition();
    transition = null;
    players.forEach(player => player.cancel());
    players = [];
    clearAnchor();
    document.documentElement.classList.remove('km-transitioning');
  }
  function anchor(key) {
    return key && document.querySelector('.km-node[data-node="' + CSS.escape(key) + '"]');
  }
  function update(next, previous) {
    cancel();
    const current = serial;
    const apply = () => { if (current === serial) flushSync(() => commit(next)); };
    if (/^finance\/map(?:\/|$)/.test(previous) && /^finance\/map(?:\/|$)/.test(next)) {
      apply(); return;
    }
    if (!mapRoute.test(previous) || !mapRoute.test(next)) {
      apply(); window.scrollTo(0, 0); return;
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }

    const from = previous.split('/')[1], to = next.split('/')[1];
    const focusKey = anchor(to) ? to : from;
    if (document.startViewTransition) {
      document.documentElement.classList.add('km-transitioning');
      anchor(focusKey)?.setAttribute('data-km-focus','');
      transition = document.startViewTransition(() => {
        if (current !== serial) return;
        apply();
        clearAnchor();
        anchor(focusKey)?.setAttribute('data-km-focus','');
      });
      transition.ready.catch(() => {}); // A second navigation can skip the first snapshot.
      transition.finished.then(() => {
        if (current !== serial) return;
        transition = null;
        clearAnchor();
        document.documentElement.classList.remove('km-transitioning');
      });
      return;
    }
    // Older browsers fade down the existing content before replacing it.
    const panels = () => [...document.querySelectorAll('.km-board,.km-inspector')];
    function fade(frames, duration) {
      players = panels().map(el => el.animate(frames, {duration,easing:ease,fill:'both'}));
      return Promise.allSettled(players.map(player => player.finished));
    }
    if (!Element.prototype.animate) { apply(); return; }
    fade([{opacity:1},{opacity:.18}],140).then(() => {
      if (current !== serial) return;
      players.forEach(player => player.cancel());
      apply();
      return fade([{opacity:.18},{opacity:1}],260);
    }).then(() => { if (current === serial) cancel(); });
  }
  return { update, cancel };
}

