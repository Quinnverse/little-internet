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
  zh: string
  en: string
  doZh: string
  doEn: string
  praiseZh: string
  praiseEn: string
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
    id: 'light-sign',
    act: 'lights',
    sfx: 'lamp',
    quiet: true,
    zh: '灯串上挂着你名字的字母。晚上开灯的时候，它会亮。',
    en: 'Your initials hang on the string lights. They glow when the lamps come on.',
    doZh: '点一下灯串。',
    doEn: 'Tap the string lights.',
    praiseZh: '就是这样，一个一个跑过去。夜里更好看。',
    praiseEn: 'That’s it — one after another. Better after dark.',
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
