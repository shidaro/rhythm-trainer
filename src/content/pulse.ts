import { exercise } from './exercise';
import type { Section } from './exercise';

function pulse(id: string, title: string, hint: string, bpm: number, phrase: string, clicks = ['Xxxx'], bars = 8) {
  const pattern = phrase.split('|');
  const src = Array.from({ length: bars }, (_, index) => pattern[index % pattern.length]).join(' | ');
  return exercise(id, title, hint, bpm, '4/4: ' + src, { mode: 'pulse', clicks });
}

const steady = 'q q q q';
const pairs = '8 8 8 8 8 8 8 8';

export const PULSE_SECTIONS: Section[] = [
  {
    title: 'Пульс',
    exercises: [
      pulse('p01', 'Ровный шаг', 'Один удар на каждый щелчок. Сохраняй одинаковые интервалы.', 80, steady),
      pulse('p02', 'Через долю', 'Играй все четыре доли. Щелчки будут только на первой и третьей.', 80, steady, ['X-x-']),
      pulse('p03', 'Один ориентир', 'Слышна только первая доля. Заполни остальные три сам.', 85, steady, ['X---']),
      pulse('p04', 'Такт тишины', 'Чередуй такт с метрономом и такт без него. Играй непрерывно.', 80, steady, ['Xxxx', '----'], 9),
      pulse('p05', 'Внутренний пульс', 'После каждого такта с метрономом держи темп три такта сам.', 90, steady,
        ['Xxxx', '----', '----', '----'], 17),
    ],
  },
  {
    title: 'Деление',
    exercises: [
      pulse('p06', 'По два', 'Играй дважды за долю. Первый удар совпадает со щелчком.', 70, pairs),
      pulse('p07', 'По три', 'Играй три равных удара на каждый щелчок.', 65, 'tri tri tri tri'),
      pulse('p08', 'По четыре', 'Чередуй четыре быстрых удара на долю и один длинный.', 55, '16 16 16 16 q 16 16 16 16 q'),
      pulse('p09', 'Два или три', 'Один такт играй по два удара на долю, следующий — по три.', 65, pairs + '|tri tri tri tri'),
    ],
  },
  {
    title: 'Акценты',
    exercises: [
      pulse('p10', 'Вторая и четвёртая', 'Слушай все доли. Играй только акценты на «два» и «четыре».', 85, 'qr q qr q', ['xXxX']),
      pulse('p11', 'Сдвиг акцента', 'Играй только сильный щелчок. В каждом новом такте он смещается на долю.', 80,
        'q qr qr qr|qr q qr qr|qr qr q qr|qr qr qr q', ['Xxxx', 'xXxx', 'xxXx', 'xxxX']),
      pulse('p12', 'Против акцента', 'Акцент смещается, а ты играй только на «раз» и «три».', 90, 'q qr q qr',
        ['Xxxx', 'xXxx', 'xxXx', 'xxxX']),
      pulse('p13', 'Между акцентами', 'Играй на «и» между щелчками. Сильные доли меняются каждый такт.', 75,
        '8r 8 8r 8 8r 8 8r 8', ['XxXx', 'xXxX']),
    ],
  },
];
