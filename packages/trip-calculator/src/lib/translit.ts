/** Офіційна транслітерація українських назв латиницею (постанова КМУ № 55 від 27.01.2010). */
const BASE: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch',
  ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', "'": '', '’': '', ʼ: '',
}
const START: Record<string, string> = { є: 'ye', ї: 'yi', й: 'y', ю: 'yu', я: 'ya' }

export function translit(text: string): string {
  let out = ''
  let prev = ''
  for (const ch of text) {
    const low = ch.toLowerCase()
    const start = !/[\p{L}'’ʼ]/u.test(prev)
    let next = start && low in START ? START[low] : BASE[low]
    if (low === 'г' && prev.toLowerCase() === 'з') next = 'gh'
    if (next === undefined) out += ch
    else out += ch !== low && next ? next[0].toUpperCase() + next.slice(1) : next
    prev = ch
  }
  return out
}
