import { AppError } from '../logic/appError'
import { errors } from './errors'

/** For anything that is caught. What is not ours has no text of its own. */
export const errorText = (error: unknown): string => errors[error instanceof AppError ? error.code : 'unknown']
