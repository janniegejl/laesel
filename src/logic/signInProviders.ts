/** Who can say who she is, instead of a password. */
export type Provider = 'google' | 'apple'

/** How she shows that it is her. */
export type Credentials = { method: 'password'; password: string } | { method: Provider }
