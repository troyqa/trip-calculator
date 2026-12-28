import type { Lang } from './types'

const NAMES: Record<string, [string, string]> = {
  'UA-05': ['Вінницька обл.', 'Vinnytsia region'], 'UA-07': ['Волинська обл.', 'Volyn region'],
  'UA-09': ['Луганська обл.', 'Luhansk region'], 'UA-12': ['Дніпропетровська обл.', 'Dnipropetrovsk region'],
  'UA-14': ['Донецька обл.', 'Donetsk region'], 'UA-18': ['Житомирська обл.', 'Zhytomyr region'],
  'UA-21': ['Закарпатська обл.', 'Zakarpattia region'], 'UA-23': ['Запорізька обл.', 'Zaporizhzhia region'],
  'UA-26': ['Івано-Франківська обл.', 'Ivano-Frankivsk region'], 'UA-30': ['Київ', 'Kyiv'],
  'UA-32': ['Київська обл.', 'Kyiv region'], 'UA-35': ['Кіровоградська обл.', 'Kirovohrad region'],
  'UA-40': ['Севастополь', 'Sevastopol'], 'UA-43': ['АР Крим', 'Crimea'],
  'UA-46': ['Львівська обл.', 'Lviv region'], 'UA-48': ['Миколаївська обл.', 'Mykolaiv region'],
  'UA-51': ['Одеська обл.', 'Odesa region'], 'UA-53': ['Полтавська обл.', 'Poltava region'],
  'UA-56': ['Рівненська обл.', 'Rivne region'], 'UA-59': ['Сумська обл.', 'Sumy region'],
  'UA-61': ['Тернопільська обл.', 'Ternopil region'], 'UA-63': ['Харківська обл.', 'Kharkiv region'],
  'UA-65': ['Херсонська обл.', 'Kherson region'], 'UA-68': ['Хмельницька обл.', 'Khmelnytskyi region'],
  'UA-71': ['Черкаська обл.', 'Cherkasy region'], 'UA-74': ['Чернігівська обл.', 'Chernihiv region'],
  'UA-77': ['Чернівецька обл.', 'Chernivtsi region'],
}

export const REGION_CODES = Object.keys(NAMES)

export const regionName = (code: string, lang: Lang) => NAMES[code]?.[lang === 'uk' ? 0 : 1] ?? code
