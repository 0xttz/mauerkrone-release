function playbackButton(voice, lines, available, display, single = false) {
  if (!voice || !lines.length || (voice.V && !available())) return null;
  const button = document.createElement('button');
  button.type = 'button';
  const update = playing => {
    button.setAttribute('aria-pressed', String(playing));
    display(button, playing);
  };
  update(false);
  if (!voice.V) {
    button.hidden = true;
    voice.bereit?.then(() => { button.hidden = !available(); });
  }
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return voice.still(single);
    update(true);
    voice.folge(lines, () => update(false), single);
  });
  return button;
}

export function listenButton(voice, lines, label = 'Anhören', style = '') {
  return playbackButton(voice, lines, () => lines.every(line => voice.hat(line.who, line.txt)), (button, playing) => {
    button.className = 'knopf still' + (style ? ' ' + style : '');
    button.textContent = playing ? 'Anhalten' : label;
  });
}

// Keep full readings as a single control. Mixed briefs and closing speeches allow playback per speaker.
export function lineButton(voice, mission, lines, line, speaker) {
  if (!speaker || !['eco', 'trail'].includes(mission?.kind)) return null;
  const available = () => voice.hat(line.who, line.txt) && lines.some(q => !voice.hat(q.who, q.txt));
  return playbackButton(voice, [line], available, (button, playing) => {
    button.className = 'voice-line';
    button.setAttribute('aria-label', playing ? 'Anhalten' : speaker + ' anhören');
  }, true);
}
