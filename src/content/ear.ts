import { exercise } from './exercise';
import type { Section } from './exercise';

function ear(id: string, title: string, bpm: number, src: string) {
  return exercise(id, title, 'Запомни рисунок. После второго отсчёта повтори его по памяти.', bpm, src, { mode: 'ear' });
}

export const EAR_SECTIONS: Section[] = [
  {
    title: 'Один такт',
    exercises: [
      ear('e01', 'Первые шаги', 75, '4/4: q q h'),
      ear('e02', 'Ответ', 80, '4/4: h q q'),
      ear('e03', 'Пропуск', 80, '4/4: q qr q q'),
      ear('e04', 'Быстрая пара', 75, '4/4: q 8 8 q q'),
    ],
  },
  {
    title: 'Два такта',
    exercises: [
      ear('e05', 'Перекличка', 80, '4/4: q q 8 8 q | 8 8 q h'),
      ear('e06', 'Кружение', 85, '3/4: q 8 8 q | h q'),
      ear('e07', 'С паузой', 80, '4/4: q 8 8 qr q | qr 8 8 q q'),
      ear('e08', 'Смещение', 75, '4/4: 8 q 8 q q | q 8r 8 h'),
    ],
  },
  {
    title: 'Четыре такта',
    exercises: [
      ear('e09', 'Два мотива', 80, '4/4: q 8 8 q q | h q q | q 8 8 q q | q qr h'),
      ear('e10', 'Вальс', 85, '3/4: q q q | q 8 8 q | h q | q qr q'),
      ear('e11', 'Пружина', 70, '4/4: q tri q q | tri q h | q tri q q | 8 8 q h'),
      ear('e12', 'Финальная фраза', 75, '4/4: q 8 8 q q | 8 q 8 h | q 8 16 16 q qr | 8 8 q h'),
    ],
  },
];
