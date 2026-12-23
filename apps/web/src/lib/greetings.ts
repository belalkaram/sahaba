/**
 * Welcome lines in Saudi dialect (adapted to Egyptian at runtime by DialectProvider when IP is EG),
 * picked by who is signing in, how long since their last visit on this device, and the time of day.
 */
export type GreetingAudience = 'student' | 'teacher' | 'parent' | 'admin';

export interface GreetingInput {
  audience: GreetingAudience;
  name: string;
  /** Previous visit on this device; null when there is none (we then claim nothing about absence). */
  lastVisit: Date | null;
  now: Date;
  /** 0 <= seed < 1, chooses one line from the matching pool. */
  seed: number;
}

export type Absence = 'unknown' | 'today' | 'recent' | 'week' | 'long';

export interface Greeting {
  title: string;
  line: string;
}

export function absenceOf(lastVisit: Date | null, now: Date): Absence {
  if (!lastVisit) return 'unknown';
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(lastVisit)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days <= 3) return 'recent';
  if (days <= 13) return 'week';
  return 'long';
}

const TITLES: Record<'morning' | 'evening' | 'night', string[]> = {
  morning: ['صباح الخير يا {name}', 'صباح النور يا {name}', 'يسعد صباحك يا {name}', 'أهلًا وسهلًا يا {name}'],
  evening: ['مساء الخير يا {name}', 'مساء النور يا {name}', 'يا هلا والله يا {name}', 'حيّاك الله يا {name}'],
  night: ['سهرانين يا {name}؟', 'يا هلا بك يا {name}', 'مساء الورد يا {name}', 'حيّاك يا {name}'],
};

const COMMON: Record<Absence, string[]> = {
  unknown: ['نوّرت المنصة.', 'أهلًا بك، الله يحييك.', 'سعيدين بوجودك معنا.'],
  today: ['رجعت لنا بسرعة، ما شاء الله عليك.', 'حيّاك مرة ثانية.', 'نكمّل من وين وقفنا؟'],
  recent: ['زين إنك رجعت.', 'يا هلا، اشتقنا لك شوي.', 'وش أخبارك؟ عساك طيّب.'],
  week: ['وينك يا طويل العمر؟ لك كم يوم ما شفناك.', 'غبت علينا شوي، عسى المانع خير.', 'رجعتك تفرّح، يلا نعوّض اللي فات.'],
  long: ['يا هلا بالغالي! لك فترة طويلة ما دخلت.', 'طوّلت الغيبة، وحشتنا والله.', 'نوّرت من جديد، ما فات شي ما يتعوّض.'],
};

const BY_AUDIENCE: Record<GreetingAudience, string[]> = {
  student: ['شدّ حيلك، وكل درس يقرّبك من هدفك.', 'خطوة صغيرة اليوم تفرق بكرة.', 'جاهز تتعلّم شي جديد؟'],
  teacher: ['طلابك محظوظين فيك، الله يعطيك العافية.', 'يعطيك العافية، يومك مبارك.', 'أثرك كبير، الله يقوّيك.'],
  parent: ['متابعتك لعيالك تفرق معهم كثير.', 'الله يخليهم لك ويوفقهم.', 'كل أخبار عيالك هنا.'],
  admin: ['يعطيك العافية على إدارة المكان.', 'كل شي تحت يدك، بالتوفيق.', 'عساك على القوة.'],
};

export function greetingFor({ audience, name, lastVisit, now, seed }: GreetingInput): Greeting {
  const hour = now.getHours();
  const part = hour >= 4 && hour < 12 ? 'morning' : hour >= 12 && hour < 23 ? 'evening' : 'night';
  const absence = absenceOf(lastVisit, now);
  // Absence speaks first; a same-day or unknown visit mixes in the audience's own lines.
  const lines = absence === 'week' || absence === 'long' ? COMMON[absence] : [...COMMON[absence], ...BY_AUDIENCE[audience]];
  const pick = (pool: string[]) => pool[Math.min(pool.length - 1, Math.floor(seed * pool.length))];
  const firstName = name.trim().split(/\s+/)[0] ?? '';
  return {
    title: firstName ? pick(TITLES[part]).replace('{name}', firstName) : 'يا هلا والله',
    line: pick(lines),
  };
}
