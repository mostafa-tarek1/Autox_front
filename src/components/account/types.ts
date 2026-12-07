/** UI shapes shared by the account pages, the cart's address card and the withdrawal forms. */

/**
 * What the address form fills in: a city and one address text. The form keeps city, district,
 * street and building as fields and composes the text from them.
 */
export interface TraderAddressValues {
  cityId: string
  address: string
}

export interface PersonalValues {
  name: string
  /** Local format: 05XXXXXXXX. */
  phone: string
  email: string
}

/** What the bank account form sends (`POST bank-accounts`, spec 022). */
export interface BankAccountValues {
  bankName: string
  holder: string
  /** Without spaces, upper-case: SA0380000000608010167519. */
  iban: string
}

/** One radio card of the withdrawal's account picker: an approved account. */
export interface BankAccountChoice {
  id: string
  bankName: string
  /** Shown as is (masked from the API, or grouped in fours). */
  iban: string
}
