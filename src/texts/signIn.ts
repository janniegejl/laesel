/** The texts on the sign-in page that are not in auth.ts. */
export const signIn = {
  title: { 'sign-in': 'Log ind', 'sign-up': 'Opret bruger', reset: 'Ny adgangskode' },
  /** On the button, while she waits. */
  busy: { 'sign-in': 'Logger ind…', 'sign-up': 'Opretter bruger…', reset: 'Sender…' },
  resetHelp: 'Skriv din e-mail, så sender vi et link, hvor du kan vælge en ny adgangskode.',
  sendReset: 'Send linket',
  or: 'eller',
  noUser: 'Har du ikke en bruger endnu?',
  hasUser: 'Har du allerede en bruger?',
} as const
