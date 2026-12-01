/**
 * The first walk through the house.
 *
 * Boo does not point at anything and there is no list to tick off. It walks you to a piece of
 * furniture, says what the thing is and what you can do with it, and then waits for your hand.
 * When you do it the thing answers on the spot — the door swings, the letters run, Boo jumps —
 * and only then does the walk go on. Nothing to dismiss, nothing to read twice.
 */
export type TourStop = {
  id: string
  act?: 'door' | 'lights' | 'boo' | 'page'
  /** left open so the page itself is the answer */
  quiet?: boolean
  sfx?: 'door' | 'lamp' | 'chime' | 'paper' | 'tick'
  /** The thing that answers this stop, when the stop is not itself a thing. */
  answersTo?: string
  /** Said in the room, kept shorter than the card: the card explains, the room speaks. */
  bubbleZh?: string
  bubbleEn?: string
  zh: string
  en: string
  doZh: string
  doEn: string
  praiseZh: string
  praiseEn: string
}

/**
 * The first thing said in a new home is a welcome, not a rule about leaving. It stands before the walk, has nothing
 * to focus (the first frame is the whole room), and its hand is the window — which is also today's first small thing,
 * so the two asks on screen are one ask.
 */
export const WELCOME: TourStop = {
  id: 'welcome',
  answersTo: 'window',
  act: 'lights',
  sfx: 'lamp',
  zh: '你回来了。窗子、书桌、唱片机，以后都归你。',
  en: 'You’re home. The window, the desk, the record player — yours now.',
  doZh: '点一下窗边的环，让光进来。',
  doEn: 'Tap the ring by the window, and let the light in.',
  bubbleZh: '欢迎回家。',
  bubbleEn: 'Welcome home.',
  praiseZh: '这样就好。屋里亮着，外面也亮着。',
  praiseEn: 'There. Lit inside, and lit out there too.',
}

export const TOUR: TourStop[] = [
  {
    id: 'door',
    act: 'door',
    sfx: 'door',
    quiet: true,
    zh: '这是你家的门。想出去的时候，点它。',
    en: 'This is your front door. Tap it when you want to go out.',
    doZh: '点一下门。',
    doEn: 'Tap the door.',
    praiseZh: '听见风了吗？外面一直亮着，院子和广场都在等你。',
    praiseEn: 'Feel that? Outside is always lit — the yard and the square are waiting.',
  },
  {
    id: 'computer',
    sfx: 'tick',
    zh: '这张桌子是你的。屏幕亮着，里面装着你留下的东西。',
    en: 'This desk is yours. The screen is on, and it holds what you keep.',
    doZh: '点一下屏幕。',
    doEn: 'Tap the screen.',
    praiseZh: '东西都在这儿，慢慢看。',
    praiseEn: 'It’s all in here. Take your time.',
  },
  {
    id: 'pet',
    act: 'boo',
    sfx: 'chime',
    quiet: true,
    zh: '这是 Boo。它记得你所有日子，你不在的时候它就在这儿。',
    en: 'And this is Boo. It remembers your days, and waits here when you’re gone.',
    doZh: '点一下 Boo。',
    doEn: 'Tap Boo.',
    praiseZh: '我在呢。以后想说话，随时来。',
    praiseEn: 'I’m here. Come talk whenever you like.',
  },
  {
    id: 'diary',
    act: 'page',
    sfx: 'paper',
    zh: '桌上摊着一页空白。今天的一件小事，写在这里。',
    en: 'There’s a blank page open on the desk. One small thing from today lives here.',
    doZh: '点一下这页纸。',
    doEn: 'Tap the page.',
    praiseZh: '写一句就够了，只给自己看也可以。',
    praiseEn: 'One line is enough. Private is fine too.',
  },
]
