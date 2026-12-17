import { renderTrio } from './render';
import type { Style } from './backing';

self.onmessage = ({ data }: MessageEvent<{ style: Style; bpm: number }>) => {
  const channels = renderTrio(data.style, data.bpm);
  self.postMessage(channels, { transfer: channels.map((channel) => channel.buffer) });
};
