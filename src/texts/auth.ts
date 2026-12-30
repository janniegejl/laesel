export const auth = {
  email: 'E-mail',
  passcode: 'Adgangskode',
  signIn: 'Log ind',
  signUp: 'Opret bruger',
  /** Apple only allows its own words for this, in Danish too. */
  continueWith: { google: 'Fortsæt med Google', apple: 'Fortsæt med Apple' },
  signOut: 'Log ud',
  forgotPassword: 'Glemt adgangskode?',
  /** The same whether or not the address has a user. */
  resetSent: 'Hvis der er en bruger med den e-mail, har vi sendt et link til en ny adgangskode.',
} as const
