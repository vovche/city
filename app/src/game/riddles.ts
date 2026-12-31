// What a tourist in the taxi says in English and what it can mean: idioms on getting in, a clue to
// the place, the price at the end. Texts only; who goes where is in game/tourist.ts. The places are
// those of the map, and nothing is claimed about them that the map does not show.

export interface Choice {
  text: string;
  /** What the tourist answers to a wrong one, in English; the right one has none. */
  reply?: string;
}

export interface Riddle {
  /** In English. */
  say: string;
  /** What the driver has to decide, in Ukrainian. */
  ask: string;
  /** The first one is right; the window shuffles them. */
  options: readonly Choice[];
  hint: string;
  why: string;
}

const MEANING = 'Про що мова?';
const phrase = (
  say: string,
  right: string,
  wrong: readonly [text: string, reply: string][],
  hint: string,
  why: string,
): Riddle => ({
  say,
  ask: MEANING,
  options: [{ text: right }, ...wrong.map(([text, reply]) => ({ text, reply }))],
  hint,
  why,
});

/** Phrases that mean something else than their words, by the tourist who says them. */
export const PHRASES = {
  oliver: [
    phrase(
      'Could you open the boot, please?',
      'Просить відчинити багажник',
      [
        ['Просить тебе роззутися', 'Keep your shoes on! I mean the back of the car.'],
        ['Питає, де купити чоботи', 'I’ve got shoes, thanks. I’ve also got a big suitcase.'],
      ],
      'Поруч із ним стоїть величезна валіза.',
      'Boot у Британії — це і чобіт, і багажник. Американець сказав би trunk, а це ще й хобот.',
    ),
    phrase(
      'The bus left without me!',
      'Автобус поїхав без нього',
      [
        ['Автобус чекає на нього ліворуч', 'It’s not on the left. It’s gone!'],
        ['Автобус повернув ліворуч', 'It didn’t turn left. It just left!'],
      ],
      'Автобуса ніде не видно: ні ліворуч, ні праворуч.',
      'Left — це і «ліворуч», і «поїхав»: минулий час від leave.',
    ),
  ],
  emma: [
    phrase(
      'Can you give me a hand with this backpack?',
      'Просить допомогти з рюкзаком',
      [
        ['Хоче потиснути тобі руку', 'Nice to meet you too! But the backpack is still here.'],
        ['Просить помахати рюкзаку', 'It’s a backpack. It can’t wave back.'],
      ],
      'Рюкзак більший за саму Емму.',
      'Give a hand — допомогти, майже як наше «подати руку допомоги».',
    ),
    phrase(
      'It was raining cats and dogs in Dublin!',
      'У Дубліні була страшенна злива',
      [
        ['У Дубліні коти билися з собаками', 'Nobody was fighting. I just got very wet!'],
        ['У Дубліні з дахів стрибали тварини', 'Nobody jumped, I promise. It was only water.'],
      ],
      'Її парасолька досі мокра.',
      'Англійською ллє «котами й собаками», а в нас — як із відра.',
    ),
  ],
  william: [
    phrase(
      'I’m all ears! Tell me about your town.',
      'Він уважно слухає',
      [
        ['Він хвалиться великими вухами', 'My ears are normal, thank you. I’m just listening.'],
        ['У нього болять вуха', 'I don’t need a doctor. I need a story!'],
      ],
      'Він замовк і чекає на твою розповідь.',
      'I’m all ears — дослівно «я весь вуха». Ми кажемо «я весь увага».',
    ),
    phrase(
      'Finding a taxi here was a piece of cake!',
      'Знайти таксі було дуже легко',
      [
        ['У таксі продають торт', 'What a pity! I like cake. But no.'],
        ['Він загубив шматок торта', 'My cake is safe. I ate it.'],
      ],
      'Він задоволений, бо чекав лише хвилину.',
      'A piece of cake — дуже легка справа. У нас це «раз плюнути».',
    ),
  ],
  margaret: [
    phrase(
      'Take your time, dear.',
      'Просить не поспішати',
      [
        ['Просить забрати свій годинник', 'Keep your watch, dear. Just drive slowly.'],
        ['Просить їхати швидше', 'Not faster, dear! Slower.'],
      ],
      'Вона зручно вмостилася й дістала в’язання.',
      'Take your time — не поспішай, часу досить. Годинник тут ні до чого.',
    ),
    phrase(
      'My phone is dead. Could you charge it?',
      'Телефон розрядився, треба зарядити',
      [
        ['Телефону потрібен лікар', 'No doctor, dear. Just a charger.'],
        ['За телефон треба заплатити', 'I’m not selling it, dear. It needs electricity.'],
      ],
      'У руці в неї кабель.',
      'Dead про телефон — розряджений. А charge — це і заряджати, і брати плату.',
    ),
  ],
  jack: [
    phrase(
      'Can I take a picture of you and your car?',
      'Хоче сфотографувати тебе з машиною',
      [
        ['Хоче забрати картину з машини', 'I won’t take anything away. Just smile!'],
        ['Хоче купити твою машину', 'It’s a great car, but I only want a photo.'],
      ],
      'На шиї в нього фотоапарат.',
      'Take a picture — сфотографувати, хоча take — «брати», а picture — ще й «картина».',
    ),
    phrase(
      'It’s my first time here. I have butterflies in my stomach!',
      'Він хвилюється',
      [
        ['Він наївся метеликів', 'I had pancakes for breakfast, not butterflies!'],
        ['Він ловить метеликів', 'I’m not catching anything. Look, my hands are shaking!'],
      ],
      'Руки в нього трохи тремтять.',
      'Butterflies in the stomach — хвилювання. У нас від нього мурашки, а в них метелики.',
    ),
  ],
} as const satisfies Record<string, readonly Riddle[]>;

export interface Clue {
  say: string;
  /** The place the words seem to name. */
  decoy: SightId;
  /** The words worth knowing. */
  hint: string;
  why: string;
}

export interface Sight {
  /** How the map knows it: a kind that stands there once, or the beginning of the name. */
  kind?: string;
  name?: string;
  /** What the tourist says when brought up by mistake. */
  no: string;
  clues: readonly Clue[];
}

export type SightId =
  | 'station'
  | 'bus'
  | 'hotel'
  | 'library'
  | 'cinema'
  | 'planetarium'
  | 'post'
  | 'museum'
  | 'cathedral'
  | 'oil'
  | 'power';

export const SIGHTS: Readonly<Record<SightId, Sight>> = {
  station: {
    kind: 'station',
    no: 'The railway station? No trains for me, please!',
    clues: [
      {
        say: 'I’m going home by train. The bus is too slow for me.',
        decoy: 'bus',
        hint: 'by train — поїздом, too slow — надто повільний',
        why: 'Додому їдуть поїздом, а автобус згадано лише тому, що він повільний.',
      },
      {
        say: 'My sister is arriving by rail. I must meet her on the platform.',
        decoy: 'bus',
        hint: 'by rail — залізницею, platform — перон',
        why: 'By rail — залізницею. Сестру треба зустріти на пероні.',
      },
    ],
  },
  bus: {
    kind: 'bus',
    no: 'The bus station? I don’t need a bus, thank you.',
    clues: [
      {
        say: 'I missed my train, so now I’m going by bus.',
        decoy: 'station',
        hint: 'missed my train — поїзд поїхав без мене, so — тому',
        why: 'I missed my train — поїзд уже поїхав. Тож тепер автобус.',
      },
      {
        say: 'My coach leaves at four. No, not a football coach!',
        decoy: 'station',
        hint: 'leaves — вирушає; тренер (football coach) нікуди не їде',
        why: 'Coach — це тренер, а в Британії ще й міжміський автобус.',
      },
    ],
  },
  hotel: {
    kind: 'hotel',
    no: 'A hotel? I’m not sleepy at all!',
    clues: [
      {
        say: 'I’ve booked a room for two nights.',
        decoy: 'library',
        hint: 'a room for two nights — кімната на дві ночі',
        why: 'Book — книжка, але to book — забронювати. Кімнату на дві ночі дають у готелі.',
      },
      {
        say: 'I haven’t slept since yesterday. Museums can wait, a bed can’t!',
        decoy: 'museum',
        hint: 'I haven’t slept — без сну, since yesterday — від учора, bed — ліжко',
        why: 'Музеї зачекають, а ліжко — ні. Отже, готель.',
      },
    ],
  },
  library: {
    kind: 'library',
    no: 'The library? Shh! No, not today.',
    clues: [
      {
        say: 'I’ve seen the film. Now I want to borrow the book.',
        decoy: 'cinema',
        hint: 'I’ve seen the film — фільм уже переглянуто, borrow — позичити',
        why: 'Фільм уже переглянуто. Borrow — позичити, а книжки позичають у бібліотеці.',
      },
      {
        say: 'I finished my book on the train. I’d like to borrow another one.',
        decoy: 'station',
        hint: 'I finished my book — книжку дочитано, borrow another one — позичити ще одну',
        why: 'У поїзді книжка скінчилася. Позичити ще одну можна в бібліотеці.',
      },
    ],
  },
  cinema: {
    kind: 'cinema',
    no: 'The cinema? I’m not here for popcorn.',
    clues: [
      {
        say: 'I’ve read the book. Now I want to see it on the big screen.',
        decoy: 'library',
        hint: 'I’ve read the book — книжку вже прочитано, screen — екран',
        why: 'Книжку вже прочитано. Великий екран — у кінотеатрі.',
      },
      {
        say: 'I want to see some stars. Film stars, not the ones in the sky.',
        decoy: 'planetarium',
        hint: 'film stars — кінозірки, sky — небо',
        why: 'Зірки потрібні не з неба, а з кіно.',
      },
    ],
  },
  planetarium: {
    name: 'Планетарій',
    no: 'The planetarium? That’s too far from Earth for me.',
    clues: [
      {
        say: 'I want to see the stars, and I don’t mean film stars.',
        decoy: 'cinema',
        hint: 'stars — зірки, I don’t mean — я не про…',
        why: 'Кінозірки якраз не потрібні. Лишаються ті, що в планетарії.',
      },
      {
        say: 'I’d like to visit Mars, but my spaceship is broken. Is there a museum of planets?',
        decoy: 'museum',
        hint: 'spaceship — космічний корабель, planets — планети',
        why: 'Дім планет — це планетарій. Слово museum було пасткою.',
      },
    ],
  },
  post: {
    kind: 'post',
    no: 'The post office? I have nothing to send.',
    clues: [
      {
        say: 'I’ve written a card to my granny. Now I need a stamp.',
        decoy: 'library',
        hint: 'granny — бабуся, stamp — марка',
        why: 'Stamp — поштова марка. З нею листівка доїде до бабусі.',
      },
      {
        say: 'This parcel must go to London. I’m staying here, so no train for me.',
        decoy: 'station',
        hint: 'parcel — посилка, I’m staying — я лишаюся',
        why: 'Їде лише посилка (parcel), а посилки відправляють із пошти.',
      },
    ],
  },
  museum: {
    kind: 'museum',
    no: 'The museum? Maybe another day.',
    clues: [
      {
        say: 'I like old things. Not old films: old things behind glass.',
        decoy: 'cinema',
        hint: 'things — речі, behind glass — за склом',
        why: 'Старі речі за склом — це музей. Старе кіно тут ні до чого.',
      },
      {
        say: 'How did people live here long ago? I want to see it, not read about it.',
        decoy: 'library',
        hint: 'long ago — давно, not read about it — не читати про це',
        why: 'Треба побачити давнє життя, а не прочитати про нього. Отже, музей.',
      },
    ],
  },
  cathedral: {
    kind: 'cathedral',
    no: 'The cathedral? It’s beautiful, but not now.',
    clues: [
      {
        say: 'I want to light a candle and look at the icons. Not the icons on my phone!',
        decoy: 'museum',
        hint: 'light a candle — запалити свічку',
        why: 'Icon — і значок на екрані, і ікона. Свічку ставлять у соборі.',
      },
      {
        say: 'I draw old churches. Today I need a dome, not a home.',
        decoy: 'hotel',
        hint: 'churches — церкви, dome — баня на церкві',
        why: 'Dome — це церковна баня, а home — дім. Одна літера, а їхати в інший бік.',
      },
    ],
  },
  oil: {
    name: 'Нафтова качалка',
    no: 'The oil pump? My tank is full, thanks.',
    clues: [
      {
        say: 'At home we call it a nodding donkey. It’s not an animal: it pumps oil.',
        decoy: 'museum',
        hint: 'nod — кивати, donkey — віслюк, oil — нафта',
        why: 'Nodding donkey, «віслюк, що киває», — так британці звуть нафтову качалку.',
      },
      {
        say: 'How do you get oil out of the ground? Not sunflower oil!',
        decoy: 'power',
        hint: 'out of the ground — з-під землі, sunflower — соняшник',
        why: 'Oil — і олія, і нафта. З-під землі качають нафту.',
      },
    ],
  },
  power: {
    name: 'Стара електростанція',
    no: 'The old power station? No, I’m full of energy already.',
    clues: [
      {
        say: 'I’m looking for an old station, but no trains stop there. It made electricity.',
        decoy: 'station',
        hint: 'made electricity — виробляла електрику',
        why: 'Power station — електростанція. Поїзди там справді не спиняються.',
      },
      {
        say: 'It’s old and it has towers, but nobody prayed there. They made electricity.',
        decoy: 'cathedral',
        hint: 'towers — вежі, prayed — молилися',
        why: 'Вежі є, але це не собор: там виробляли електрику.',
      },
    ],
  },
};
