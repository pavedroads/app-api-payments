// Finds the number of a real card in what somebody sent. Such a number never enters this company, only the token that stands for it.

/**
 * 13 to 19 digits that begin like a bank's card, in one piece or in groups with the same space or hyphen between them.
 * A letter beside them means that they belong to something else: every tenth random key of a customer would look like a card otherwise.
 */
const LIKE_A_CARD = /(?<![0-9A-Za-z])(?:[3-6]\d|2[2-7])\d\d([ -]?)\d{4,6}\1\d{2,5}(?:\1\d{1,7}){0,2}(?![0-9A-Za-z])/g

export function holdsCardNumber(text: string): boolean {
  return [...text.matchAll(LIKE_A_CARD)].some(([found]) => {
    const digits = found.replace(/\D/g, '')
    return digits.length >= 13 && digits.length <= 19 && lastDigitFits(digits)
  })
}

/** The last digit of a card follows from the others (Luhn). Of ten other numbers nine do not fit. */
function lastDigitFits(digits: string): boolean {
  const sum = [...digits].reverse().reduce((sum, digit, place) => {
    const value = Number(digit) * (place % 2 === 1 ? 2 : 1)
    return sum + (value > 9 ? value - 9 : value)
  }, 0)
  return sum % 10 === 0
}
