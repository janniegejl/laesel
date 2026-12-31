import { describe, expect, it } from 'vitest'
import { ownPath, redirectFor } from '../../src/logic/signInPath'

describe('where to go after signing in', () => {
  it.each(['/', '/konto', '/konto?fane=kopi#ned', '/?form=open'])('%s is a page of the app', (path) => {
    expect(ownPath(path)).toBe(path)
  })

  it.each([
    'https://evil.example/',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/.//evil.example',
    '/x/..//evil.example',
    'data:text/html,x',
    'konto',
    '',
    undefined,
    null,
    ['/konto', '//evil.example'],
  ])('%s is not, so she comes to the shelf', (address) => {
    expect(ownPath(address)).toBe('/')
  })
})

describe('who may see a page', () => {
  const account = { fullPath: '/konto?fane=kopi', isSignIn: false, isPublic: false, next: undefined }
  const signIn = { fullPath: '/sign-in', isSignIn: true, isPublic: true, next: '/konto?fane=kopi' }

  it('asks her to sign in first, and remembers the page she wanted', () => {
    expect(redirectFor(account, false)).toBe('/sign-in?next=%2Fkonto%3Ffane%3Dkopi')
    expect(redirectFor({ ...account, fullPath: '/' }, false)).toBe('/sign-in')
    expect(redirectFor(signIn, false)).toBeNull()
  })

  it('shows the front page first to someone who comes to the shelf from outside', () => {
    const shelf = { ...account, fullPath: '/' }
    expect(redirectFor({ ...shelf, isArrival: true }, false)).toBe('/welcome')
    expect(redirectFor({ ...shelf, isArrival: true }, true)).toBeNull()
    expect(redirectFor({ ...account, isArrival: true }, false)).toBe('/sign-in?next=%2Fkonto%3Ffane%3Dkopi')
  })

  it('takes her from the sign-in page to that page when she is signed in', () => {
    expect(redirectFor(signIn, true)).toBe('/konto?fane=kopi')
    expect(redirectFor({ ...signIn, next: '//evil.example' }, true)).toBe('/')
    expect(redirectFor(account, true)).toBeNull()
  })

  it('leaves a public page alone', () => {
    expect(redirectFor({ ...account, isPublic: true }, false)).toBeNull()
  })
})
