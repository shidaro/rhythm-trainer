import { EAR_SECTIONS } from './ear';
import type { Section, Task } from './exercise';
import { PULSE_SECTIONS } from './pulse';
import { READING_SECTIONS } from './reading';

export type Mode = Task['mode'];

export const COURSES: Record<Mode, { title: string; sections: Section[] }> = {
  pulse: { title: 'Чувство ритма', sections: PULSE_SECTIONS },
  ear: { title: 'Повтори на слух', sections: EAR_SECTIONS },
  reading: { title: 'Чтение с листа', sections: READING_SECTIONS },
};
