// The two Firebase projects of the app, one for QA and one for real users. Null until the project exists.
// The web key in here is public by design: every visitor gets it, and firestore.rules protects the data.
import type { FirebaseOptions } from 'firebase/app'

export const firebaseConfig: Readonly<Record<'qa' | 'production', FirebaseOptions | null>> = {
  qa: null,
  production: null,
}
